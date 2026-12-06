import { Platform } from 'react-native';

export const C = {
  bg: '#05070F',
  bg2: '#0A1230',
  panel: 'rgba(14,30,70,0.55)',
  line: 'rgba(61,220,255,0.28)',
  blue: '#1E9BFF',
  cyan: '#3DDCFF',
  text: '#E6F1FF',
  dim: '#7C93B8',
  danger: '#FF4D6D',
  ok: '#38E6A5',
  warn: '#FFC857',
};

export const FONT = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string,
};

export const S = { xs: 4, sm: 8, md: 14, lg: 20, xl: 28 };
