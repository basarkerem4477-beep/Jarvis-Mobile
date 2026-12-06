import { AppState as RNAppState } from 'react-native';
import {
  addMessage, createConversation, getJson, getMessages, listConversations, renameConversation,
  selectRelevantContext, setJson,
} from '../db/database';
import { getState, patchSettings, setState, type Settings } from '../state/store';
import { analyzeHardware, getLoadAdvice } from './hardware';
import { byId, ofKind, recommendLlm, recommendStt, loadLoadHistory } from './models';
import { deleteModel, downloadModel, loadInstalled, pauseDownload } from './downloader';
import { friendlyError, generate, getLoadedId, loadModel, stopGeneration, unloadModel, type LlmMessage } from './llm';
import { cancelRecording, isRecording, loadStt, startRecording, stopAndTranscribe } from './stt';
import { speak, stopSpeaking } from './tts';
import { executeTool, parseToolCall, quickIntent, setupNotificationHandler, toolPrompt } from './tools';
import type { CatalogEntry, JarvisStatus } from '../types';

let busy = false;
let bgTimer: ReturnType<typeof setTimeout> | null = null;

function setStatus(status: JarvisStatus, detail = '') {
  setState({ status, statusDetail: detail });
}

function idleStatus(): JarvisStatus {
  const s = getState();
  if (!s.settings.activeLlm || !s.installed[s.settings.activeLlm]) return 'no-model';
  return s.loadedLlm ? 'offline-ready' : 'ready';
}

function refreshIdle() {
  const st = idleStatus();
  const detail =
    st === 'no-model'
      ? 'Model indirilmemiş'
      : st === 'offline-ready'
        ? 'Çevrimdışı kullanıma hazır'
        : 'Hazır';
  setStatus(st, detail);
}

// ---------- Başlatma ----------
export async function bootstrap() {
  setupNotificationHandler();

  const saved = await getJson<Partial<Settings>>('app_settings', {});
  patchSettings(saved);

  const [hardware, installed, history] = await Promise.all([analyzeHardware(), loadInstalled(), loadLoadHistory()]);
  setState({ hardware, installed, loadHistory: history });

  // İlk açılışta cihaza uygun modeli öner
  const s = getState().settings;
  if (!s.activeLlm) patchSettings({ activeLlm: recommendLlm(hardware, history, s.nCtx).id });
  if (!s.activeStt) patchSettings({ activeStt: recommendStt(hardware).id });
  await persistSettings();

  // Son sohbeti aç ya da yeni sohbet başlat
  const convs = await listConversations();
  const id = convs[0]?.id ?? (await createConversation());
  setState({ conversationId: id, messages: await getMessages(id) });

  // Uygulama arka plana geçince model belleği bırakılır (pil + bellek)
  RNAppState.addEventListener('change', (st) => {
    if (bgTimer) clearTimeout(bgTimer);
    if (st !== 'active' && getState().settings.unloadInBackground) {
      bgTimer = setTimeout(async () => {
        if (!busy) {
          await unloadModel();
          setState({ loadedLlm: null });
          refreshIdle();
        }
      }, 3 * 60 * 1000);
    }
  });

  setState({ ready: true });
  refreshIdle();
}

export async function persistSettings() {
  await setJson('app_settings', getState().settings);
}

export async function changeSetting(p: Partial<Settings>) {
  const before = getState().settings;
  patchSettings(p);
  await persistSettings();
  // Bağlam uzunluğu veya GPU değişirse model yeni ayarla yeniden yüklenmeli
  const needsReload =
    (p.nCtx !== undefined && p.nCtx !== before.nCtx) || (p.useGpu !== undefined && p.useGpu !== before.useGpu);
  if (needsReload && getState().loadedLlm && !busy) {
    await unloadModel();
    setState({ loadedLlm: null });
    refreshIdle();
  }
}

// ---------- Model yönetimi ----------
export async function startDownload(entry: CatalogEntry) {
  const set = (d: any) => setState((s) => ({ downloads: { ...s.downloads, [entry.id]: d } }));
  try {
    await downloadModel(entry, set);
  } catch {
    /* hata zaten arayüze bildirildi */
  }
  setState({ installed: await loadInstalled() });
  refreshIdle();
}

export async function pause(entry: CatalogEntry) {
  await pauseDownload(entry);
  setState((s) => ({ downloads: { ...s.downloads, [entry.id]: { state: 'paused', progress: s.downloads[entry.id]?.progress ?? 0 } } }));
}

export async function removeModel(entry: CatalogEntry) {
  if (getLoadedId() === entry.id) {
    await unloadModel();
    setState({ loadedLlm: null });
  }
  await deleteModel(entry);
  setState((s) => {
    const d = { ...s.downloads };
    delete d[entry.id];
    return { downloads: d, installed: { ...s.installed } };
  });
  setState({ installed: await loadInstalled() });
  refreshIdle();
}

export async function selectModel(entry: CatalogEntry) {
  if (entry.kind === 'llm') {
    await changeSetting({ activeLlm: entry.id });
    if (getState().loadedLlm && getState().loadedLlm !== entry.id) {
      await unloadModel();
      setState({ loadedLlm: null });
    }
  } else if (entry.kind === 'stt') {
    await changeSetting({ activeStt: entry.id });
  }
  refreshIdle();
}

async function ensureLlm(): Promise<boolean> {
  const s = getState();
  const id = s.settings.activeLlm;
  const entry = id ? byId(id) : undefined;
  if (!entry || !s.installed[entry.id]) return false;
  if (s.loadedLlm === entry.id) return true;

  setStatus('loading', `${entry.name} yükleniyor…`);
  try {
    const r = await loadModel(entry, { nCtx: s.settings.nCtx, gpu: s.settings.useGpu });
    setState({ loadedLlm: entry.id, loadHistory: await loadLoadHistory() });
    void r;
    return true;
  } catch (e) {
    setState({ loadHistory: await loadLoadHistory() });
    // Bellek yetersizse daha küçük bir model öner
    const smaller = ofKind('llm')
      .filter((m) => m.approxBytes < entry.approxBytes && s.installed[m.id])
      .sort((a, b) => b.approxBytes - a.approxBytes)[0];
    const hint = smaller ? ` Kurulu daha küçük model var: ${smaller.name}. Model ekranından seçebilirsin.` : ' Daha küçük bir model indirmeyi dene.';
    throw new Error(friendlyError(e) + hint);
  }
}

export async function warmUp() {
  if (busy) return;
  busy = true;
  try {
    await ensureLlm();
  } catch (e: any) {
    await pushAssistant(e.message);
  } finally {
    busy = false;
    refreshIdle();
  }
}

// ---------- Sohbet ----------
async function pushAssistant(text: string) {
  const cid = getState().conversationId!;
  const m = await addMessage(cid, 'assistant', text);
  setState((s) => ({ messages: [...s.messages, m] }));
}

function buildHistory(budgetTokens: number): LlmMessage[] {
  const msgs = getState().messages.filter((m) => m.role !== 'system');
  const out: LlmMessage[] = [];
  let used = 0;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const cost = Math.ceil(msgs[i].content.length / 2.5);
    if (used + cost > budgetTokens) break;
    used += cost;
    out.unshift({ role: msgs[i].role as 'user' | 'assistant', content: msgs[i].content });
  }
  return out;
}

function systemPrompt(context: string[]): string {
  const now = new Date().toLocaleString('tr-TR', { dateStyle: 'full', timeStyle: 'short' });
  return [
    "Sen JARVIS'sin: kullanıcının telefonunda, internet olmadan çalışan kişisel yapay zekâ asistanı.",
    'Her zaman Türkçe, kısa ve net yanıt ver. Bilmediğin şeyi uydurma, bilmediğini söyle.',
    'Telefonda bir işlem gerekiyorsa yanıtının SONUNA tek satır olarak şunu yaz:',
    '<tool>{"name":"ARAC_ADI","args":{...}}</tool>',
    'Yalnızca aşağıdaki araçları kullan. Araç gerekmiyorsa <tool> yazma.',
    toolPrompt(),
    `Şu an: ${now}.`,
    context.length ? 'Kullanıcı hakkında bildiklerin:\n' + context.join('\n') : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function sendUserText(text: string, opts: { spoken?: boolean } = {}) {
  const clean = text.trim();
  if (!clean || busy) return;
  busy = true;
  const st = getState();
  const cid = st.conversationId!;
  try {
    setStatus('thinking', 'Düşünüyor…');
    const um = await addMessage(cid, 'user', clean);
    setState((s) => ({ messages: [...s.messages, um], streamingText: '' }));
    if (st.messages.length === 0) await renameConversation(cid, clean.slice(0, 40));

    // 1) Net komutlar: doğrulanmış araç katmanına doğrudan
    const quick = quickIntent(clean);
    if (quick) {
      const r = await executeTool(quick);
      await finishReply((r.ok ? '✓ ' : '✗ ') + r.message, opts.spoken);
      return;
    }

    // 2) Yerel model
    let ready = false;
    try {
      ready = await ensureLlm();
    } catch (e: any) {
      await finishReply(e.message, false);
      return;
    }
    if (!ready) {
      await finishReply('Henüz bir yapay zekâ modeli indirilmemiş. "Model" ekranından cihazına uygun modeli indir.', false);
      return;
    }

    setStatus('thinking', 'Düşünüyor…');
    const advice = await getLoadAdvice();
    const s = getState().settings;
    const context = await selectRelevantContext(clean);
    const history = buildHistory(Math.floor(s.nCtx * 0.45));
    const maxTokens = Math.max(48, Math.floor(s.maxTokens * advice.maxTokensFactor));

    let reply = '';
    try {
      reply = await generate(
        [{ role: 'system', content: systemPrompt(context) }, ...history],
        { maxTokens, onText: (t) => setState({ streamingText: t }) },
      );
    } catch (e) {
      await finishReply(friendlyError(e), false);
      return;
    }

    // 3) Araç isteği varsa doğrula ve çalıştır
    const parsed = parseToolCall(reply);
    let finalText = parsed.cleaned || '';
    if (parsed.call) {
      const r = await executeTool(parsed.call);
      finalText = (finalText ? finalText + '\n\n' : '') + (r.ok ? '✓ ' : '✗ ') + r.message;
    } else if (parsed.error) {
      finalText = (finalText ? finalText + '\n\n' : '') + '✗ ' + parsed.error;
    }
    if (advice.reason) finalText += `\n(${advice.reason})`;
    await finishReply(finalText || '…', opts.spoken);
  } finally {
    busy = false;
    setState({ streamingText: '', level: 0 });
    if (getState().status !== 'speaking') refreshIdle();
  }
}

async function finishReply(text: string, spoken?: boolean) {
  const cid = getState().conversationId!;
  const m = await addMessage(cid, 'assistant', text);
  setState((s) => ({ messages: [...s.messages, m], streamingText: '' }));
  const s = getState().settings;
  if (spoken || s.autoSpeak) {
    setStatus('speaking', 'Konuşuyor…');
    await speak(text, s.ttsEngine, (on) => {
      if (!on) refreshIdle();
    });
  }
}

export async function stopReply() {
  await stopGeneration();
  await stopSpeaking();
  refreshIdle();
}

export async function newChat() {
  if (busy) return;
  const id = await createConversation();
  setState({ conversationId: id, messages: [], streamingText: '' });
}

export async function openChat(id: number) {
  if (busy) return;
  setState({ conversationId: id, messages: await getMessages(id), streamingText: '' });
}

// ---------- Ses ----------
export async function micToggle() {
  if (isRecording()) {
    setStatus('thinking', 'Ses metne çevriliyor…');
    try {
      const text = await stopAndTranscribe();
      setState({ lastHeard: text, level: 0 });
      if (!text) {
        refreshIdle();
        return;
      }
      await sendUserText(text, { spoken: true });
    } catch (e) {
      await pushAssistant('Ses tanıma hatası: ' + friendlyError(e));
      refreshIdle();
    }
    return;
  }
  if (busy) return;
  try {
    const sttId = getState().settings.activeStt;
    const entry = sttId ? byId(sttId) : undefined;
    if (!entry || !getState().installed[entry.id]) {
      await pushAssistant('Ses tanıma modeli indirilmemiş. "Model" ekranından Whisper modelini indir.');
      return;
    }
    setStatus('loading', 'Ses tanıma hazırlanıyor…');
    await loadStt(entry);
    await startRecording(
      (l) => setState({ level: l }),
      () => void micToggle(),
    );
    setStatus('listening', 'Dinliyor…');
  } catch (e: any) {
    await cancelRecording();
    await pushAssistant(e?.message ?? 'Mikrofon açılamadı.');
    refreshIdle();
  }
}

export { stopSpeaking };
