/**
 * Dosya işlemlerinin tamamı BU dosyada toplanır.
 * Expo SDK değişirse yalnızca burası güncellenir.
 * Not: "legacy" API, ilerleme gösteren ve yarım kalan indirmeyi sürdüren
 * indirme özelliğini sağladığı için seçildi.
 */
import * as FS from 'expo-file-system/legacy';

export const BASE_DIR = (FS.documentDirectory ?? '') + 'jarvis/';
export const MODELS_DIR = BASE_DIR + 'models/';
export const CACHE_DIR = (FS.cacheDirectory ?? '') + 'jarvis/';

export async function ensureDir(uri: string) {
  const info = await FS.getInfoAsync(uri);
  if (!info.exists) await FS.makeDirectoryAsync(uri, { intermediates: true });
}

export async function fileSize(uri: string): Promise<number> {
  const info = await FS.getInfoAsync(uri);
  return info.exists && 'size' in info && typeof info.size === 'number' ? info.size : 0;
}

export async function exists(uri: string): Promise<boolean> {
  return (await FS.getInfoAsync(uri)).exists;
}

export async function remove(uri: string) {
  await FS.deleteAsync(uri, { idempotent: true });
}

export async function move(from: string, to: string) {
  await remove(to);
  await FS.moveAsync({ from, to });
}

export async function freeDisk(): Promise<number | null> {
  try {
    return await FS.getFreeDiskStorageAsync();
  } catch {
    return null;
  }
}

export async function totalDisk(): Promise<number | null> {
  try {
    return await FS.getTotalDiskCapacityAsync();
  } catch {
    return null;
  }
}

export async function writeBase64(uri: string, b64: string) {
  await FS.writeAsStringAsync(uri, b64, { encoding: FS.EncodingType.Base64 });
}

export function createResumable(
  url: string,
  fileUri: string,
  onProgress: (written: number, total: number) => void,
  resumeData?: string,
) {
  return FS.createDownloadResumable(
    url,
    fileUri,
    {},
    (p) => onProgress(p.totalBytesWritten, p.totalBytesExpectedToWrite),
    resumeData,
  );
}

/** SHA-256 özetini cihaz üzerinde hesaplamayı dener. Desteklenmezse null döner. */
export async function sha256Of(uri: string): Promise<string | null> {
  try {
    const mod: any = await import('expo-file-system');
    const file = new mod.File(uri);
    if (typeof file.digest !== 'function') return null;
    const out = await file.digest('SHA-256');
    if (typeof out === 'string') return out.toLowerCase();
    if (out instanceof Uint8Array) {
      return Array.from(out).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return null;
  } catch {
    return null;
  }
}

export function stripScheme(uri: string): string {
  return uri.replace(/^file:\/\//, '');
}
