import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { C, FONT, S } from '../theme';
import type { JarvisStatus } from '../types';

export const STATUS_TEXT: Record<JarvisStatus, string> = {
  ready: 'HAZIR',
  listening: 'DİNLİYOR',
  thinking: 'DÜŞÜNÜYOR',
  speaking: 'KONUŞUYOR',
  loading: 'MODEL YÜKLENİYOR',
  'offline-ready': 'ÇEVRİMDIŞI KULLANIMA HAZIR',
  'no-model': 'MODEL GEREKLİ',
};

// ---------- Panel ----------
export function Panel({ title, children, style }: { title?: string; children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[styles.panel, style]}>
      {title ? <Text style={styles.panelTitle}>{title.toUpperCase()}</Text> : null}
      {children}
      <View style={[styles.corner, { top: -1, left: -1 }]} />
      <View style={[styles.corner, { bottom: -1, right: -1, transform: [{ rotate: '180deg' }] }]} />
    </View>
  );
}

// ---------- Düğme ----------
export function Btn({
  label, onPress, kind = 'primary', disabled, small,
}: { label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; small?: boolean }) {
  const color = kind === 'danger' ? C.danger : kind === 'ghost' ? C.dim : C.cyan;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        { borderColor: color, opacity: disabled ? 0.35 : pressed ? 0.7 : 1, paddingVertical: small ? 6 : 11 },
        kind === 'primary' && { backgroundColor: 'rgba(30,155,255,0.18)' },
      ]}
    >
      <Text style={[styles.btnText, { color, fontSize: small ? 12 : 14 }]}>{label}</Text>
    </Pressable>
  );
}

export function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

// ---------- Yapay zekâ çekirdeği ----------
export function Core({ status, level, size = 200 }: { status: JarvisStatus; level: number; size?: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  const spin2 = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const reactive = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(Animated.timing(spin2, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [spin, spin2]);

  const fast = status === 'thinking' || status === 'loading';
  useEffect(() => {
    const dur = fast ? 600 : status === 'speaking' ? 450 : 1800;
    const p = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: dur, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: dur, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    p.start();
    return () => p.stop();
  }, [status, fast, pulse]);

  useEffect(() => {
    Animated.timing(reactive, { toValue: level, duration: 90, useNativeDriver: true }).start();
  }, [level, reactive]);

  const rot = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const rot2 = spin2.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const scale = Animated.add(pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.04] }), reactive.interpolate({ inputRange: [0, 1], outputRange: [0, 0.22] }));
  const tint = status === 'listening' ? C.ok : status === 'speaking' ? C.cyan : status === 'no-model' ? C.warn : C.blue;

  const d = (k: number) => size * k;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[styles.ring, { width: d(1), height: d(1), borderRadius: d(0.5), borderColor: tint, borderStyle: 'dashed', opacity: 0.45, transform: [{ rotate: rot }] }]} />
      <Animated.View style={[styles.ring, { width: d(0.82), height: d(0.82), borderRadius: d(0.41), borderColor: C.cyan, borderWidth: 2, borderTopColor: 'transparent', borderBottomColor: 'transparent', transform: [{ rotate: rot2 }] }]} />
      <Animated.View style={[styles.ring, { width: d(0.64), height: d(0.64), borderRadius: d(0.32), borderColor: tint, borderWidth: 1, opacity: 0.7, transform: [{ scale }] }]} />
      <Animated.View
        style={{
          width: d(0.38), height: d(0.38), borderRadius: d(0.19), backgroundColor: tint,
          opacity: 0.9, transform: [{ scale }], shadowColor: tint, shadowOpacity: 0.9, shadowRadius: 24, elevation: 12,
        }}
      />
      <View style={{ position: 'absolute', width: d(0.14), height: d(0.14), borderRadius: d(0.07), backgroundColor: '#fff', opacity: 0.85 }} />
    </View>
  );
}

// ---------- Ses dalgaları ----------
export function Waves({ level, active, bars = 28 }: { level: number; active: boolean; bars?: number }) {
  const vals = useRef(Array.from({ length: bars }, () => new Animated.Value(0.1))).current;
  useEffect(() => {
    const id = setInterval(() => {
      vals.forEach((v, i) => {
        const base = active ? 0.15 + level * 0.9 : 0.06;
        const jitter = active ? Math.random() * 0.5 : 0.02;
        const shape = 0.5 + 0.5 * Math.sin((i / bars) * Math.PI);
        Animated.timing(v, { toValue: Math.min(1, (base + jitter) * shape + 0.05), duration: 110, useNativeDriver: true }).start();
      });
    }, 120);
    return () => clearInterval(id);
  }, [active, level, vals, bars]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 44, gap: 3 }}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={{ width: 4, height: 40, borderRadius: 2, backgroundColor: C.cyan, opacity: 0.85, transform: [{ scaleY: v }] }} />
      ))}
    </View>
  );
}

export function Header({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>{title}</Text>
      {right}
    </View>
  );
}

export function StatusPill({ status, detail }: { status: JarvisStatus; detail: string }) {
  const color = status === 'no-model' ? C.warn : status === 'listening' ? C.ok : C.cyan;
  return (
    <View style={[styles.pill, { borderColor: color }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text style={{ color, fontFamily: FONT.mono, fontSize: 12, letterSpacing: 1.2 }}>{STATUS_TEXT[status]}</Text>
      {detail && STATUS_TEXT[status] !== detail.toUpperCase() ? <Text style={{ color: C.dim, fontSize: 12 }}> · {detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, borderRadius: 6,
    padding: S.md, marginBottom: S.md,
  },
  panelTitle: { color: C.cyan, fontFamily: FONT.mono, fontSize: 11, letterSpacing: 2, marginBottom: S.sm },
  corner: { position: 'absolute', width: 14, height: 14, borderColor: C.cyan, borderTopWidth: 2, borderLeftWidth: 2 },
  btn: { borderWidth: 1, borderRadius: 4, paddingHorizontal: S.md, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontWeight: '700', letterSpacing: 0.8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 12 },
  rowLabel: { color: C.dim, fontSize: 13, flexShrink: 0 },
  rowValue: { color: C.text, fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'right' },
  ring: { position: 'absolute', borderWidth: 1.5 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: S.sm, marginBottom: S.sm },
  headerTitle: { color: C.text, fontSize: 22, fontWeight: '800', letterSpacing: 3 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'center', flexWrap: 'wrap', justifyContent: 'center',
  },
});
