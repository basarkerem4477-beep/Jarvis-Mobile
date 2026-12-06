import * as Speech from 'expo-speech';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { CACHE_DIR, ensureDir, stripScheme, writeBase64, exists } from './fs';
import { byId, localUri } from './models';

/**
 * İki seslendirme motoru vardır:
 *  1) "piper"  : Piper Türkçe ses modeli + Sherpa-ONNX (tamamen çevrimdışı, önerilen)
 *  2) "system" : Telefonun kendi Türkçe sesi (yedek; ses paketi cihazda kuruluysa çevrimdışı çalışır)
 * Piper başlatılamazsa otomatik olarak sisteme düşülür ve bu durum arayüzde gösterilir.
 */

let speaking = false;
let player: AudioPlayer | null = null;
let piper: any = null;
let piperFailed: string | null = null;
let cancelFlag = false;

export const isSpeaking = () => speaking;
export const piperError = () => piperFailed;

/** Okumaya uygun hale getirir: biçimlendirme, bağlantı, emoji temizlenir. */
export function cleanForSpeech(t: string): string {
  return t
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' bağlantı ')
    .replace(/[*_#>`~|]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSentences(t: string): string[] {
  const parts = t.match(/[^.!?…\n]+[.!?…]?/g) ?? [t];
  return parts.map((p) => p.trim()).filter(Boolean);
}

async function ensurePiper(): Promise<any> {
  if (piper) return piper;
  const entry = byId('piper-tr-fettah-medium');
  if (!entry) throw new Error('Piper kaydı yok.');
  const dir = localUri(entry);
  if (!(await exists(dir + 'tokens.txt'))) throw new Error('Piper ses modeli indirilmemiş.');

  // DİKKAT: react-native-sherpa-onnx API'si bu ortamda doğrulanamadı (ağ kapalıydı).
  // Aşağıdaki çağrılar kütüphane belgelerine göre yazıldı; ilk cihaz testinde
  // başarısız olursa sistem sesine otomatik düşülür. Bkz. PROGRESS.md.
  const sherpa: any = require('react-native-sherpa-onnx');
  const create = sherpa.createTTS ?? sherpa.createTts ?? sherpa.initializeTTS;
  if (typeof create !== 'function') throw new Error('Sherpa TTS API bulunamadı.');
  piper = await create({
    modelPath: { type: 'file', path: stripScheme(dir) },
    modelType: 'vits',
    numThreads: 2,
  });
  return piper;
}

function floatToWavB64(samples: ArrayLike<number>, sampleRate: number): string {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function playUri(uri: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      player?.remove();
    } catch {
      /* yok say */
    }
    const p = createAudioPlayer({ uri });
    player = p;
    const sub = p.addListener('playbackStatusUpdate', (st: any) => {
      if (st?.didJustFinish) {
        sub.remove();
        resolve();
      }
    });
    p.play();
  });
}

async function speakPiper(sentences: string[]) {
  const engine = await ensurePiper();
  await ensureDir(CACHE_DIR);
  for (let i = 0; i < sentences.length; i++) {
    if (cancelFlag) return;
    const out: any = await engine.generateSpeech(sentences[i], { sid: 0, speed: 1.0 });
    const samples = out?.samples ?? out?.audio;
    const rate = out?.sampleRate ?? 22050;
    if (!samples) throw new Error('Piper ses üretmedi.');
    const uri = CACHE_DIR + `tts${i % 2}.wav`;
    await writeBase64(uri, floatToWavB64(samples, rate));
    if (cancelFlag) return;
    await playUri(uri);
  }
}

function speakSystem(sentences: string[]): Promise<void> {
  return new Promise((resolve) => {
    let i = 0;
    const next = () => {
      if (cancelFlag || i >= sentences.length) return resolve();
      Speech.speak(sentences[i++], {
        language: 'tr-TR',
        rate: 0.95,
        pitch: 1.0,
        onDone: next,
        onStopped: () => resolve(),
        onError: () => resolve(),
      });
    };
    next();
  });
}

export async function speak(text: string, engine: 'piper' | 'system', onState?: (speaking: boolean) => void) {
  const clean = cleanForSpeech(text);
  if (!clean) return;
  await stopSpeaking();
  cancelFlag = false;
  speaking = true;
  onState?.(true);
  const sentences = splitSentences(clean);
  try {
    if (engine === 'piper' && !piperFailed) {
      try {
        await speakPiper(sentences);
        return;
      } catch (e: any) {
        piperFailed = String(e?.message ?? e);
        piper = null;
      }
    }
    await speakSystem(sentences);
  } finally {
    speaking = false;
    onState?.(false);
  }
}

export async function stopSpeaking() {
  cancelFlag = true;
  try {
    await Speech.stop();
  } catch {
    /* yok say */
  }
  try {
    player?.pause();
  } catch {
    /* yok say */
  }
  speaking = false;
}

export function resetPiperFailure() {
  piperFailed = null;
  piper = null;
}
