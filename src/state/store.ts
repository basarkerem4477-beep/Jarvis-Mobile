import { useSyncExternalStore } from 'react';
import type { ChatMsg, DownloadState, HardwareInfo, InstalledInfo, JarvisStatus } from '../types';
import type { LoadHistory } from '../services/models';

export interface Settings {
  autoSpeak: boolean; // yanıtları sesli oku
  useGpu: boolean; // GPU hızlandırmayı dene
  nCtx: number; // bağlam uzunluğu
  maxTokens: number; // en fazla yanıt uzunluğu
  ttsEngine: 'piper' | 'system';
  unloadInBackground: boolean;
  activeLlm: string | null;
  activeStt: string | null;
}

export interface AppState {
  ready: boolean;
  status: JarvisStatus;
  statusDetail: string;
  hardware?: HardwareInfo;
  installed: Record<string, InstalledInfo>;
  downloads: Record<string, DownloadState>;
  loadHistory: LoadHistory;
  loadedLlm: string | null;
  conversationId: number | null;
  messages: ChatMsg[];
  streamingText: string;
  level: number; // mikrofon / ses seviyesi 0..1
  lastHeard: string; // son tanınan konuşma
  settings: Settings;
}

const initial: AppState = {
  ready: false,
  status: 'loading',
  statusDetail: 'Başlatılıyor…',
  installed: {},
  downloads: {},
  loadHistory: {},
  loadedLlm: null,
  conversationId: null,
  messages: [],
  streamingText: '',
  level: 0,
  lastHeard: '',
  settings: {
    autoSpeak: false,
    useGpu: false,
    nCtx: 2048,
    maxTokens: 384,
    ttsEngine: 'system',
    unloadInBackground: true,
    activeLlm: null,
    activeStt: null,
  },
};

let state: AppState = initial;
const listeners = new Set<() => void>();

export const getState = () => state;

export function setState(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

export function patchSettings(p: Partial<Settings>) {
  setState((s) => ({ settings: { ...s.settings, ...p } }));
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

/** Onay penceresi arayüz tarafından kaydedilir; hassas işlemlerden önce çağrılır. */
type Confirm = (title: string, message: string) => Promise<boolean>;
let confirmFn: Confirm = async () => false;
export const registerConfirm = (fn: Confirm) => {
  confirmFn = fn;
};
export const confirmAction: Confirm = (t, m) => confirmFn(t, m);
