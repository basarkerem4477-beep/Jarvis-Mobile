import { PermissionsAndroid, Platform } from 'react-native';
import type { WhisperContext } from 'whisper.rn';

// Yerel kütüphaneler açılışta değil, ilk kullanımda yüklenir (açılış çökmesini önler).
const initWhisper = (opts: any): Promise<WhisperContext> => require('whisper.rn').initWhisper(opts);
const pcm = () => require('@fugood/react-native-audio-pcm-stream').default;
const LiveAudioStream = {
  init: (o: Record<string, unknown>) => pcm().init(o),
  on: (e: 'data', cb: (b64: string) => void) => pcm().on(e, cb),
  start: () => pcm().start(),
  stop: () => pcm().stop(),
};
import type { CatalogEntry } from '../types';
import { CACHE_DIR, ensureDir, exists, stripScheme, writeBase64, remove } from './fs';
import { localUri } from './models';
import { stopSpeaking } from './tts';

let whisper: WhisperContext | null = null;
let whisperId: string | null = null;

let chunks: Uint8Array[] = [];
let recording = false;
let autoStop: ReturnType<typeof setTimeout> | null = null;
let listening = false;

const SAMPLE_RATE = 16000;
const MAX_SECONDS = 30;

export const isRecording = () => recording;

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    s += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(s);
}

function wavFromPcm(pcm: Uint8Array): Uint8Array {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, SAMPLE_RATE, true);
  v.setUint32(28, SAMPLE_RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

export async function requestMicPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
      title: 'Mikrofon izni',
      message: 'JARVIS, konuşmanı çevrimdışı metne çevirmek için mikrofona ihtiyaç duyar.',
      buttonPositive: 'İzin ver',
      buttonNegative: 'Vazgeç',
    });
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }
  // iOS izin penceresini ilk kayıtta kendisi gösterir (Info.plist açıklamasıyla).
  return true;
}

export async function loadStt(entry: CatalogEntry) {
  if (whisper && whisperId === entry.id) return;
  await releaseStt();
  const uri = localUri(entry);
  if (!(await exists(uri))) throw new Error('Ses tanıma modeli indirilmemiş.');
  whisper = await initWhisper({ filePath: stripScheme(uri) });
  whisperId = entry.id;
}

export async function releaseStt() {
  try {
    await whisper?.release();
  } catch {
    /* yok say */
  }
  whisper = null;
  whisperId = null;
}

/** Kaydı başlatır. onLevel, 0..1 arası ses seviyesini bildirir (animasyon için). */
export async function startRecording(onLevel: (l: number) => void, onAutoStop: () => void): Promise<void> {
  if (recording) return;
  if (!whisper) throw new Error('Önce ses tanıma modelini indir ve yükle.');
  if (!(await requestMicPermission())) throw new Error('Mikrofon izni verilmedi.');
  await stopSpeaking(); // seslendirme ile kayıt çakışmasın

  chunks = [];
  LiveAudioStream.init({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    bitsPerSample: 16,
    audioSource: 6,
    bufferSize: 4096,
    wavFile: '',
  } as any);
  if (!listening) {
    LiveAudioStream.on('data', (b64: string) => {
      if (!recording) return;
      const bytes = b64ToBytes(b64);
      chunks.push(bytes);
      let sum = 0;
      const n = bytes.length >> 1;
      const view = new DataView(bytes.buffer, bytes.byteOffset, n * 2);
      for (let i = 0; i < n; i++) {
        const s = view.getInt16(i * 2, true) / 32768;
        sum += s * s;
      }
      const rms = n ? Math.sqrt(sum / n) : 0;
      onLevel(Math.min(1, rms * 6));
    });
    listening = true;
  }
  recording = true;
  LiveAudioStream.start();
  autoStop = setTimeout(onAutoStop, MAX_SECONDS * 1000);
}

/** Kaydı durdurur ve Türkçe metne çevirir. */
export async function stopAndTranscribe(): Promise<string> {
  if (!recording) return '';
  recording = false;
  if (autoStop) clearTimeout(autoStop);
  try {
    LiveAudioStream.stop();
  } catch {
    /* yok say */
  }
  const total = chunks.reduce((s, c) => s + c.length, 0);
  if (total < SAMPLE_RATE * 2 * 0.4) {
    chunks = [];
    return ''; // 0,4 saniyeden kısa: boş say
  }
  const pcm = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    pcm.set(c, o);
    o += c.length;
  }
  chunks = [];

  await ensureDir(CACHE_DIR);
  const wavUri = CACHE_DIR + 'rec.wav';
  await writeBase64(wavUri, bytesToB64(wavFromPcm(pcm)));
  try {
    if (!whisper) throw new Error('Ses tanıma modeli yüklü değil.');
    const { promise } = whisper.transcribe(stripScheme(wavUri), { language: 'tr' } as any);
    const { result } = await promise;
    return String(result ?? '').trim();
  } finally {
    await remove(wavUri);
  }
}

export async function cancelRecording() {
  recording = false;
  if (autoStop) clearTimeout(autoStop);
  try {
    LiveAudioStream.stop();
  } catch {
    /* yok say */
  }
  chunks = [];
}
