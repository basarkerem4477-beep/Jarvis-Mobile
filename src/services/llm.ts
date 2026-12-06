import type { LlamaContext } from 'llama.rn';

// Yerel kütüphane açılışta değil, ilk kullanımda yüklenir (açılış çökmesini önler).
const initLlama = (params: any): Promise<LlamaContext> => require('llama.rn').initLlama(params);
import type { CatalogEntry } from '../types';
import { localUri, recordLoad } from './models';
import { exists, stripScheme } from './fs';

let ctx: LlamaContext | null = null;
let loadedId: string | null = null;
let loading: Promise<void> | null = null;

export const getLoadedId = () => loadedId;

/** Teknik hataları anlaşılır Türkçe mesaja çevirir. */
export function friendlyError(e: unknown): string {
  const m = String((e as any)?.message ?? e ?? '').toLowerCase();
  if (m.includes('memory') || m.includes('alloc') || m.includes('oom')) {
    return 'Telefonun belleği bu model için yetmedi. Daha küçük bir model seç.';
  }
  if (m.includes('no such file') || m.includes('not found') || m.includes('enoent')) {
    return 'Model dosyası bulunamadı. Model ekranından tekrar indir.';
  }
  if (m.includes('invalid') || m.includes('gguf') || m.includes('unsupported')) {
    return 'Model dosyası okunamadı veya bu sürümle uyumlu değil. Dosyayı silip tekrar indir.';
  }
  if (m.includes('network') || m.includes('internet')) {
    return 'İnternet bağlantısı yok.';
  }
  return 'Beklenmeyen bir hata oldu: ' + String((e as any)?.message ?? e).slice(0, 160);
}

export async function loadModel(entry: CatalogEntry, opts: { nCtx: number; gpu: boolean }): Promise<{ gpu: boolean }> {
  if (loading) await loading;
  if (ctx && loadedId === entry.id) return { gpu: false };
  await unloadModel();

  const uri = localUri(entry);
  if (!(await exists(uri))) throw new Error('Model dosyası bulunamadı.');
  const path = stripScheme(uri);

  let gpuUsed = false;
  const run = (async () => {
    const tryInit = async (gpuLayers: number) =>
      initLlama({
        model: path,
        n_ctx: opts.nCtx,
        n_gpu_layers: gpuLayers,
        use_mlock: false,
        // llama.rn sürümüne göre ek alanlar kabul edilir; bilinmeyenler yok sayılır
      } as any);
    try {
      ctx = await tryInit(opts.gpu ? 99 : 0);
      gpuUsed = !!(ctx as any)?.gpu;
    } catch (e) {
      if (opts.gpu) {
        // GPU başarısız olursa CPU ile tekrar dene
        ctx = await tryInit(0);
      } else {
        throw e;
      }
    }
    loadedId = entry.id;
    await recordLoad(entry.id, 'ok');
  })();
  loading = run;
  try {
    await run;
  } catch (e) {
    ctx = null;
    loadedId = null;
    await recordLoad(entry.id, 'fail');
    throw e;
  } finally {
    loading = null;
  }
  return { gpu: gpuUsed };
}

export async function unloadModel() {
  if (ctx) {
    try {
      await ctx.release();
    } catch {
      /* zaten bırakılmış olabilir */
    }
  }
  ctx = null;
  loadedId = null;
}

export async function stopGeneration() {
  try {
    await ctx?.stopCompletion();
  } catch {
    /* yok say */
  }
}

/** <think>...</think> bloklarını akış sırasında ayıklar; arayüz düşünme metniyle dolmaz. */
export class ThinkFilter {
  private buf = '';
  private inThink = false;
  push(chunk: string): string {
    this.buf += chunk;
    let out = '';
    for (;;) {
      if (this.inThink) {
        const end = this.buf.indexOf('</think>');
        if (end === -1) {
          // kapanış henüz gelmedi; tamponu çok büyütme
          if (this.buf.length > 8) this.buf = this.buf.slice(-8);
          return out;
        }
        this.buf = this.buf.slice(end + 8);
        this.inThink = false;
      } else {
        const start = this.buf.indexOf('<think>');
        if (start === -1) {
          // "<thi" gibi yarım bir etiket sonda olabilir; bir sonraki parçayı bekle
          const lt = this.buf.lastIndexOf('<');
          if (lt !== -1 && '<think>'.startsWith(this.buf.slice(lt))) {
            out += this.buf.slice(0, lt);
            this.buf = this.buf.slice(lt);
          } else {
            out += this.buf;
            this.buf = '';
          }
          return out;
        }
        out += this.buf.slice(0, start);
        this.buf = this.buf.slice(start + 7);
        this.inThink = true;
      }
    }
  }
  flush(): string {
    const rest = this.inThink ? '' : this.buf;
    this.buf = '';
    return rest;
  }
}

export interface GenOptions {
  maxTokens: number;
  onText: (visibleSoFar: string) => void;
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Akış hâlinde yanıt üretir. Arayüz akışı ~60 ms aralıklarla güncellenir. */
export async function generate(messages: LlmMessage[], opts: GenOptions): Promise<string> {
  if (!ctx) throw new Error('Model yüklü değil.');
  const filter = new ThinkFilter();
  let visible = '';
  let last = 0;

  const params: any = {
    messages,
    n_predict: opts.maxTokens,
    temperature: 0.7,
    top_p: 0.8,
    top_k: 20,
    penalty_repeat: 1.1,
    stop: ['<|im_end|>', '<|endoftext|>'],
    // Sohbet şablonu modelin kendi (Jinja) şablonundan uygulanır; düşünme modu kapalı.
    jinja: true,
    enable_thinking: false,
  };

  const res = await ctx.completion(params, (data: any) => {
    const tok: string = data?.token ?? '';
    if (!tok) return;
    visible += filter.push(tok);
    const t = Date.now();
    if (t - last > 60) {
      last = t;
      opts.onText(visible);
    }
  });
  visible += filter.flush();
  // Bazı sürümlerde akış boş kalabilir; son metni sonuçtan al
  if (!visible.trim() && (res as any)?.text) {
    visible = String((res as any).text).replace(/<think>[\s\S]*?<\/think>/g, '');
  }
  opts.onText(visible);
  return visible.trim();
}
