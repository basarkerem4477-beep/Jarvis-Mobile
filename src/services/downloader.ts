import { getJson, setJson, delSetting, getSetting, setSetting } from '../db/database';
import type { CatalogEntry, DownloadState, InstalledInfo } from '../types';
import { ensureDir, exists, fileSize, move, remove, freeDisk, createResumable, sha256Of } from './fs';
import { localUri } from './models';

const HF = 'https://huggingface.co';

interface RemoteFile {
  path: string;
  size: number;
  sha256: string | null;
}

/** Hugging Face API'den dosya listesini alır. Bağlantının gerçekten var olduğunu doğrular. */
async function listRemote(repo: string, recursive: boolean): Promise<RemoteFile[]> {
  const url = `${HF}/api/models/${repo}/tree/main${recursive ? '?recursive=true' : ''}`;
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new Error('İnternet bağlantısı yok. Model indirmek için bir kereliğine internet gerekir.');
  }
  if (!res.ok) throw new Error(`Model deposuna ulaşılamadı (kod ${res.status}).`);
  const rows = (await res.json()) as any[];
  return rows
    .filter((r) => r.type === 'file')
    .map((r) => ({
      path: r.path as string,
      size: (r.lfs?.size ?? r.size ?? 0) as number,
      sha256: (r.lfs?.oid ?? null) as string | null,
    }));
}

const resumeKey = (id: string) => `dl_resume:${id}`;
const installedKey = 'installed_models';

export const loadInstalled = () => getJson<Record<string, InstalledInfo>>(installedKey, {});
async function markInstalled(id: string, info: InstalledInfo) {
  const all = await loadInstalled();
  all[id] = info;
  await setJson(installedKey, all);
}

const handles = new Map<string, ReturnType<typeof createResumable>>();

type Report = (s: DownloadState) => void;

export async function downloadModel(entry: CatalogEntry, report: Report): Promise<void> {
  try {
    report({ state: 'checking', progress: 0, message: 'Bağlantı doğrulanıyor…' });
    if (entry.file) await downloadSingle(entry, report);
    else await downloadFolder(entry, report);
  } catch (e: any) {
    report({ state: 'error', progress: 0, message: e?.message ?? 'İndirme başarısız oldu.' });
    throw e;
  }
}

async function downloadSingle(entry: CatalogEntry, report: Report) {
  const remote = (await listRemote(entry.repo, false)).find((f) => f.path === entry.file);
  if (!remote) throw new Error(`Dosya depoda bulunamadı: ${entry.file}. Katalog güncellenmeli.`);

  const free = await freeDisk();
  if (free != null && free < remote.size * 1.1) {
    throw new Error('Depolama alanı yetersiz. Yer açıp tekrar dene.');
  }

  const final = localUri(entry);
  const dir = final.slice(0, final.lastIndexOf('/') + 1);
  await ensureDir(dir);
  const part = final + '.part';
  const url = `${HF}/${entry.repo}/resolve/main/${entry.file}`;

  const saved = await getSetting(resumeKey(entry.id));
  let resumeData: string | undefined;
  if (saved) {
    try {
      resumeData = JSON.parse(saved).resumeData;
    } catch {
      /* bozuk kayıt, baştan indir */
    }
  }

  const dl = createResumable(
    url,
    part,
    (w, t) => report({ state: 'downloading', progress: t > 0 ? w / t : 0 }),
    resumeData,
  );
  handles.set(entry.id, dl);

  report({ state: 'downloading', progress: 0 });
  const result = resumeData ? await dl.resumeAsync() : await dl.downloadAsync();
  handles.delete(entry.id);
  if (!result) {
    // duraklatıldı
    report({ state: 'paused', progress: 0, message: 'Duraklatıldı. Devam ettirebilirsin.' });
    return;
  }
  if (result.status && result.status >= 400) {
    await remove(part);
    await delSetting(resumeKey(entry.id));
    throw new Error(`İndirme hatası (kod ${result.status}).`);
  }

  report({ state: 'verifying', progress: 1, message: 'Bütünlük doğrulanıyor…' });
  const size = await fileSize(part);
  if (remote.size && size !== remote.size) {
    await remove(part);
    await delSetting(resumeKey(entry.id));
    throw new Error('Dosya boyutu beklenenle uyuşmuyor. İndirme tekrar edilmeli.');
  }
  let verified: InstalledInfo['verified'] = 'size';
  if (remote.sha256) {
    const digest = await sha256Of(part);
    if (digest) {
      if (digest !== remote.sha256.toLowerCase()) {
        await remove(part);
        await delSetting(resumeKey(entry.id));
        throw new Error('SHA-256 doğrulaması başarısız. Dosya bozuk, tekrar indir.');
      }
      verified = 'sha256';
    }
  }
  await move(part, final);
  await delSetting(resumeKey(entry.id));
  await markInstalled(entry.id, { size, verified, at: Date.now() });
  report({
    state: 'done',
    progress: 1,
    message: verified === 'sha256' ? 'Hazır. SHA-256 doğrulandı.' : 'Hazır. Boyut doğrulandı (SHA-256 bu cihazda hesaplanamadı).',
  });
}

/** Çok dosyalı model (ses modeli): klasördeki tüm dosyaları sırayla indirir. */
async function downloadFolder(entry: CatalogEntry, report: Report) {
  const files = await listRemote(entry.repo, true);
  const wanted = files.filter((f) => !f.path.endsWith('.py') && !f.path.endsWith('.sh') && f.path !== '.gitattributes');
  const total = wanted.reduce((s, f) => s + f.size, 0);
  const free = await freeDisk();
  if (free != null && free < total * 1.1) throw new Error('Depolama alanı yetersiz.');

  const root = localUri(entry);
  await ensureDir(root);
  let done = 0;
  for (const f of wanted) {
    const dest = root + f.path;
    await ensureDir(dest.slice(0, dest.lastIndexOf('/') + 1));
    if ((await exists(dest)) && (await fileSize(dest)) === f.size) {
      done += f.size;
      continue;
    }
    const base = done;
    const dl = createResumable(
      `${HF}/${entry.repo}/resolve/main/${f.path}`,
      dest,
      (w) => report({ state: 'downloading', progress: total ? (base + w) / total : 0 }),
    );
    handles.set(entry.id, dl);
    const r = await dl.downloadAsync();
    handles.delete(entry.id);
    if (!r || (r.status && r.status >= 400)) throw new Error(`İndirme hatası: ${f.path}`);
    if (f.size && (await fileSize(dest)) !== f.size) throw new Error(`Boyut uyuşmuyor: ${f.path}`);
    done += f.size;
  }
  await markInstalled(entry.id, { size: total, verified: 'size', at: Date.now() });
  report({ state: 'done', progress: 1, message: 'Hazır. Dosya boyutları doğrulandı.' });
}

export async function pauseDownload(entry: CatalogEntry) {
  const h = handles.get(entry.id);
  if (!h) return;
  const snap = await h.pauseAsync();
  await setSetting(resumeKey(entry.id), JSON.stringify(snap));
  handles.delete(entry.id);
}

export async function deleteModel(entry: CatalogEntry) {
  const uri = localUri(entry);
  await remove(uri);
  await remove(uri + '.part');
  await delSetting(resumeKey(entry.id));
  const all = await loadInstalled();
  delete all[entry.id];
  await setJson(installedKey, all);
}

/** Yarım kalan indirme var mı? */
export async function hasPartial(entry: CatalogEntry): Promise<boolean> {
  return !!(await getSetting(resumeKey(entry.id)));
}
