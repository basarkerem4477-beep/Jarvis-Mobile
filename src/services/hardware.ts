import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Battery from 'expo-battery';
import { freeDisk, totalDisk } from './fs';
import type { HardwareInfo } from '../types';

/**
 * Telefonlar, uygulamaya toplam RAM'in tamamını vermez.
 * Android'de sistem ve arka plan uygulamaları yer kaplar, iOS'ta uygulama başına
 * sınır vardır. Bu yüzden "kullanılabilir RAM" için ihtiyatlı bir oran kullanılır.
 * Gerçek sonuç, modelin cihazda başarıyla yüklenip yüklenmediğiyle de düzeltilir
 * (bkz. models.ts → loadHistory).
 */
const USABLE_RATIO = Platform.OS === 'ios' ? 0.5 : 0.55;

export async function analyzeHardware(): Promise<HardwareInfo> {
  const total = Device.totalMemory ?? null;
  const archs = Device.supportedCpuArchitectures ?? [];
  const [free, totalD] = await Promise.all([freeDisk(), totalDisk()]);

  const accel: string[] = [];
  if (Platform.OS === 'ios') {
    accel.push('Metal (GPU) — Apple GPU ailesi 7 ve üstü');
  } else {
    accel.push('CPU (ARM NEON)');
    accel.push('OpenCL (yalnızca Qualcomm Adreno 700+, deneysel)');
  }
  if (archs.some((a) => a.includes('arm64'))) accel.push('arm64 optimizasyonları');

  return {
    deviceName: [Device.brand, Device.modelName].filter(Boolean).join(' ') || 'Bilinmeyen cihaz',
    os: `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Device.osVersion ?? ''}`.trim(),
    totalRamBytes: total,
    usableRamBytes: total ? Math.floor(total * USABLE_RATIO) : null,
    cpuArchs: archs,
    totalDiskBytes: totalD,
    freeDiskBytes: free,
    accel,
  };
}

export interface LoadAdvice {
  throttle: boolean;
  maxTokensFactor: number;
  reason?: string;
}

/** Pil düşükse veya güç tasarrufu açıksa yanıt uzunluğunu kısarak cihazı yormaz. */
export async function getLoadAdvice(): Promise<LoadAdvice> {
  try {
    const [level, state, lowPower] = await Promise.all([
      Battery.getBatteryLevelAsync(),
      Battery.getBatteryStateAsync(),
      Battery.isLowPowerModeEnabledAsync(),
    ]);
    const charging = state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL;
    if (level >= 0 && level < 0.08 && !charging) {
      return { throttle: true, maxTokensFactor: 0.3, reason: 'Pil çok düşük, yanıtlar kısaltıldı.' };
    }
    if (lowPower) {
      return { throttle: true, maxTokensFactor: 0.5, reason: 'Güç tasarrufu açık, yanıtlar kısaltıldı.' };
    }
  } catch {
    /* pil bilgisi yoksa normal devam */
  }
  return { throttle: false, maxTokensFactor: 1 };
}

export async function getBatteryText(): Promise<string> {
  try {
    const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
    const names: Record<number, string> = {
      [Battery.BatteryState.UNKNOWN]: 'bilinmiyor',
      [Battery.BatteryState.UNPLUGGED]: 'şarjda değil',
      [Battery.BatteryState.CHARGING]: 'şarj oluyor',
      [Battery.BatteryState.FULL]: 'dolu',
    };
    return level < 0 ? 'Pil bilgisi alınamadı.' : `Pil %${Math.round(level * 100)}, ${names[state] ?? 'bilinmiyor'}.`;
  } catch {
    return 'Pil bilgisi alınamadı.';
  }
}

export const gb = (b: number | null) => (b == null ? '—' : (b / 1024 ** 3).toFixed(1) + ' GB');
export const mb = (b: number | null) => (b == null ? '—' : Math.round(b / 1024 ** 2) + ' MB');
