export type JarvisStatus =
  | 'ready'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'loading'
  | 'offline-ready'
  | 'no-model';

export type Role = 'user' | 'assistant' | 'system';

export interface ChatMsg {
  id: number;
  conversationId: number;
  role: Role;
  content: string;
  createdAt: number;
}

export type ModelKind = 'llm' | 'stt' | 'tts';

export interface CatalogEntry {
  id: string;
  kind: ModelKind;
  name: string;
  params: string;
  repo: string; // Hugging Face repo
  file?: string; // tek dosyalık modeller
  folder?: string; // çok dosyalı modeller (ses modeli)
  approxBytes: number;
  ramNeedBytes: number; // çalışma belleği tahmini (model + bağlam + ek yük)
  quant?: string;
  license: string;
  note?: string;
}

export interface HardwareInfo {
  deviceName: string;
  os: string;
  totalRamBytes: number | null;
  usableRamBytes: number | null;
  cpuArchs: string[];
  totalDiskBytes: number | null;
  freeDiskBytes: number | null;
  accel: string[];
}

export interface InstalledInfo {
  size: number;
  verified: 'sha256' | 'size' | 'none';
  at: number;
}

export interface DownloadState {
  state: 'idle' | 'checking' | 'downloading' | 'paused' | 'verifying' | 'done' | 'error';
  progress: number; // 0..1
  message?: string;
}

export interface NoteRow {
  id: number;
  title: string;
  body: string;
  createdAt: number;
}

export interface TaskRow {
  id: number;
  title: string;
  done: number;
  dueAt: number | null;
  createdAt: number;
}

export interface ReminderRow {
  id: number;
  title: string;
  fireAt: number;
  done: number;
}

export interface MemoryRow {
  id: number;
  kind: 'preference' | 'fact';
  content: string;
  createdAt: number;
}
