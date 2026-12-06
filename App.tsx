import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { C } from './src/theme';
import { registerConfirm, useStore } from './src/state/store';
import { bootstrap } from './src/services/assistant';
import Dashboard from './src/screens/Dashboard';
import Chat from './src/screens/Chat';
import Models from './src/screens/Models';
import System from './src/screens/System';
import Notes from './src/screens/Notes';
import Memory from './src/screens/Memory';
import Settings from './src/screens/Settings';

export type Tab = 'home' | 'chat' | 'models' | 'system' | 'notes' | 'memory' | 'settings';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Panel', icon: '◉' },
  { id: 'chat', label: 'Sohbet', icon: '✦' },
  { id: 'models', label: 'Model', icon: '⬇' },
  { id: 'system', label: 'Sistem', icon: '⚙' },
  { id: 'notes', label: 'Notlar', icon: '✎' },
  { id: 'memory', label: 'Hafıza', icon: '❖' },
  { id: 'settings', label: 'Ayar', icon: '☰' },
];

function Shell() {
  const [tab, setTab] = useState<Tab>('home');
  const [err, setErr] = useState<string | null>(null);
  const ready = useStore((s) => s.ready);
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  useEffect(() => {
    registerConfirm(
      (title, message) =>
        new Promise<boolean>((resolve) => {
          Alert.alert(title, message, [
            { text: 'Hayır', style: 'cancel', onPress: () => resolve(false) },
            { text: 'Evet', onPress: () => resolve(true) },
          ], { cancelable: true, onDismiss: () => resolve(false) });
        }),
    );
    bootstrap().catch((e) => setErr(String(e?.message ?? e)));
  }, []);

  if (err) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 24, justifyContent: 'center' }}>
        <Text style={{ color: C.danger, fontSize: 18, fontWeight: '700' }}>Başlatma hatası</Text>
        <Text style={{ color: C.text, marginTop: 8 }}>{err}</Text>
        <Text style={{ color: C.dim, marginTop: 8 }}>Uygulamayı kapatıp tekrar aç. Sorun sürerse bu mesajı geliştiriciye ilet.</Text>
      </View>
    );
  }
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <ActivityIndicator color={C.cyan} size="large" />
        <Text style={{ color: C.cyan, letterSpacing: 3 }}>JARVIS BAŞLIYOR</Text>
      </View>
    );
  }

  const screen =
    tab === 'home' ? <Dashboard go={setTab} /> :
    tab === 'chat' ? <Chat /> :
    tab === 'models' ? <Models /> :
    tab === 'system' ? <System /> :
    tab === 'notes' ? <Notes /> :
    tab === 'memory' ? <Memory /> : <Settings />;

  const bar = (
    <View
      style={{
        flexDirection: landscape ? 'column' : 'row', backgroundColor: C.bg2, borderColor: C.line,
        ...(landscape ? { borderRightWidth: 1, width: 76 } : { borderTopWidth: 1 }),
      }}
    >
      {TABS.map((t) => {
        const on = t.id === tab;
        return (
          <Pressable key={t.id} onPress={() => setTab(t.id)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 }}>
            <Text style={{ color: on ? C.cyan : C.dim, fontSize: 18 }}>{t.icon}</Text>
            <Text style={{ color: on ? C.cyan : C.dim, fontSize: 10, letterSpacing: 0.5, marginTop: 2 }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={{ flex: 1, flexDirection: landscape ? 'row' : 'column', backgroundColor: C.bg }}>
      {landscape ? bar : null}
      <View style={{ flex: 1 }}>{screen}</View>
      {!landscape ? bar : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <StatusBar style="light" />
        <Shell />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
