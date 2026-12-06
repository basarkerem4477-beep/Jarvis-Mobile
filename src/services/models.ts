import type { CatalogEntry, HardwareInfo } from '../types';
import { MODELS_DIR } from './fs';
import { getJson, setJson } from '../db/database';

/**
 * Model kataloğu.
 * Kaynaklar Hugging Face'tir. Dosya adları ve boyutlar indirme sırasında
 * Hugging Face API'sinden TEKRAR doğrulanır (bkz. downloader.ts).
 * Boyutlar HF sayfalarındaki değerlere göre yaklaşıktır.
 */
const GB = 1_000_000_000;
const MIB = 1024 * 1024;

export const CATALOG: CatalogEntry[] = [
  {
    id: 'qwen3.5-0.8b-q4km',
    kind: 'llm',
    name: 'Qwen3.5 0.8B',
    params: '0,8 milyar',
    repo: 'unsloth/Qwen3.5-0.8B-GGUF',
    file: 'Qwen3.5-0.8B-Q4_K_M.gguf',
    approxBytes: 0.533 * GB,
    ramNeedBytes: 1.0 * GB,
    quant: 'Q4_K_M',
    license: 'Apache-2.0',
    note: 'En hafif. Düşük RAM için. Kısa ve basit işler.',
  },
  {
    id: 'qwen3.5-2b-q4km',
    kind: 'llm',
    name: 'Qwen3.5 2B',
    params: '2 milyar',
    repo: 'unsloth/Qwen3.5-2B-GGUF',
    file: 'Qwen3.5-2B-Q4_K_M.gguf',
    approxBytes: 1.28 * GB,
    ramNeedBytes: 2.0 * GB,
    quant: 'Q4_K_M',
    license: 'Apache-2.0',
    note: 'Denge. Çoğu orta seviye telefon için önerilir.',
  },
  {
    id: 'qwen3.5-4b-q4km',
    kind: 'llm',
    name: 'Qwen3.5 4B',
    params: '4 milyar',
    repo: 'unsloth/Qwen3.5-4B-GGUF',
    file: 'Qwen3.5-4B-Q4_K_M.gguf',
    approxBytes: 2.74 * GB,
    ramNeedBytes: 3.6 * GB,
    quant: 'Q4_K_M',
    license: 'Apache-2.0',
    note: 'En akıllı ama yavaş. 8 GB ve üstü RAM önerilir.',
  },
  {
    id: 'whisper-small-q5_1',
    kind: 'stt',
    name: 'Whisper Small (çok dilli)',
    params: '244 milyon',
    repo: 'ggerganov/whisper.cpp',
    file: 'ggml-small-q5_1.bin',
    approxBytes: 181 * MIB,
    ramNeedBytes: 0.5 * GB,
    quant: 'Q5_1',
    license: 'MIT',
    note: 'Türkçe için daha iyi sonuç verir.',
  },
  {
    id: 'whisper-base-q5_1',
    kind: 'stt',
    name: 'Whisper Base (çok dilli)',
    params: '74 milyon',
    repo: 'ggerganov/whisper.cpp',
    file: 'ggml-base-q5_1.bin',
    approxBytes: 57 * MIB,
    ramNeedBytes: 0.25 * GB,
    quant: 'Q5_1',
    license: 'MIT',
    note: 'Daha hızlı ve küçük, doğruluk daha düşük.',
  },
  {
    id: 'piper-tr-fettah-medium',
    kind: 'tts',
    name: 'Piper Türkçe — fettah (medium)',
    params: '~63 MB ONNX',
    repo: 'csukuangfj/vits-piper-tr_TR-fettah-medium',
    folder: '',
    approxBytes: 81.2 * 1_000_000,
    ramNeedBytes: 0.3 * GB,
    license: 'Ses lisansı doğrulanmalı (README → Ses lisansı)',
    note: 'Sherpa-ONNX ile çevrimdışı Türkçe ses. Dağıtımdan önce lisans kontrol edilmeli.',
  },
];

export const byId = (id: string) => CATALOG.find((m) => m.id === id);
export const ofKind = (k: CatalogEntry['kind']) => CATALOG.filter((m) => m.kind === k);

export function localUri(entry: CatalogEntry): string {
  return entry.file ? `${MODELS_DIR}${entry.kind}/${entry.file}` : `${MODELS_DIR}${entry.kind}/${entry.id}/`;
}

// ---------- Uyumluluk ----------
export type Fit = 'ok' | 'tight' | 'no' | 'unknown';

export interface Compat {
  fit: Fit;
  label: string;
  needBytes: number;
}

/** Bağlam uzunluğu arttıkça artan KV önbellek tahmini (model başına kaba değer). */
function kvBytes(entry: CatalogEntry, nCtx: number): number {
  const perToken = entry.id.includes('0.8b') ? 24_000 : entry.id.includes('2b') ? 48_000 : 96_000;
  return perToken * nCtx;
}

export function ramNeed(entry: CatalogEntry, nCtx = 2048): number {
  if (entry.kind !== 'llm') return entry.ramNeedBytes;
  // dosya boyutu + KV önbellek + ~300 MB çalışma yükü
  return entry.approxBytes + kvBytes(entry, nCtx) + 300 * MIB;
}

export function compat(entry: CatalogEntry, hw: HardwareInfo | undefined, history: LoadHistory, nCtx = 2048): Compat {
  const need = ramNeed(entry, nCtx);
  if (history[entry.id] === 'fail') {
    return { fit: 'no', label: 'Bu cihazda yüklenemedi', needBytes: need };
  }
  if (!hw || !hw.usableRamBytes) return { fit: 'unknown', label: 'RAM bilgisi yok', needBytes: need };
  if (history[entry.id] === 'ok') return { fit: 'ok', label: 'Bu cihazda çalıştı', needBytes: need };
  const usable = hw.usableRamBytes;
  if (need <= usable * 0.75) return { fit: 'ok', label: 'Uygun', needBytes: need };
  if (need <= usable) return { fit: 'tight', label: 'Sınırda, yavaş olabilir', needBytes: need };
  return { fit: 'no', label: 'RAM yetersiz', needBytes: need };
}

// ---------- Cihazda yükleme geçmişi ----------
export type LoadHistory = Record<string, 'ok' | 'fail'>;
const HK = 'load_history';

export const loadLoadHistory = () => getJson<LoadHistory>(HK, {});
export async function recordLoad(id: string, result: 'ok' | 'fail') {
  const h = await loadLoadHistory();
  h[id] = result;
  await setJson(HK, h);
}
export async function clearLoadFailure(id: string) {
  const h = await loadLoadHistory();
  delete h[id];
  await setJson(HK, h);
}

/**
 * Cihaza uygun sohbet modelini önerir.
 * Yalnızca toplam RAM'e bakmaz: dosya boyutu, bağlam, kullanılabilir RAM,
 * boş depolama ve cihazdaki yükleme sonuçlarını birlikte değerlendirir.
 * Uygun model yoksa en küçüğü önerilir.
 */
export function recommendLlm(hw: HardwareInfo | undefined, history: LoadHistory, nCtx = 2048): CatalogEntry {
  const llms = ofKind('llm').sort((a, b) => b.approxBytes - a.approxBytes); // büyükten küçüğe
  const smallest = llms[llms.length - 1];
  if (!hw) return smallest;
  for (const m of llms) {
    const c = compat(m, hw, history, nCtx);
    const diskOk = hw.freeDiskBytes == null || hw.freeDiskBytes > m.approxBytes * 1.2;
    const comfortable = hw.usableRamBytes != null && c.needBytes <= hw.usableRamBytes * 0.6;
    if ((c.fit === 'ok' || history[m.id] === 'ok') && diskOk && (comfortable || history[m.id] === 'ok')) return m;
  }
  return smallest;
}

export function recommendStt(hw: HardwareInfo | undefined): CatalogEntry {
  const small = byId('whisper-small-q5_1')!;
  const base = byId('whisper-base-q5_1')!;
  if (hw?.totalRamBytes && hw.totalRamBytes >= 4 * GB) return small;
  return base;
}
