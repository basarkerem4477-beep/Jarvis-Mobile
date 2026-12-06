import React from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { C, S } from '../theme';
import { useStore } from '../state/store';
import { Btn, Core, Header, Panel, Row, StatusPill, Waves } from '../ui/Hud';
import { byId } from '../services/models';
import { gb } from '../services/hardware';
import { micToggle, stopReply, warmUp } from '../services/assistant';
import type { Tab } from '../../App';

export default function Dashboard({ go }: { go: (t: Tab) => void }) {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const status = useStore((s) => s.status);
  const detail = useStore((s) => s.statusDetail);
  const level = useStore((s) => s.level);
  const heard = useStore((s) => s.lastHeard);
  const hw = useStore((s) => s.hardware);
  const settings = useStore((s) => s.settings);
  const installed = useStore((s) => s.installed);
  const loaded = useStore((s) => s.loadedLlm);

  const llm = settings.activeLlm ? byId(settings.activeLlm) : undefined;
  const sttOk = !!(settings.activeStt && installed[settings.activeStt]);
  const llmOk = !!(llm && installed[llm.id]);
  const busy = status === 'thinking' || status === 'speaking' || status === 'loading';

  const core = (
    <View style={{ alignItems: 'center', gap: S.md }}>
      <Core status={status} level={level} size={landscape ? Math.min(220, height - 120) : 230} />
      <StatusPill status={status} detail={detail} />
      <Waves level={level} active={status === 'listening' || status === 'speaking'} />
      {heard ? <Text style={{ color: C.dim, fontStyle: 'italic', textAlign: 'center' }}>“{heard}”</Text> : null}
      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <Btn label={status === 'listening' ? 'DURDUR VE GÖNDER' : 'KONUŞ'} onPress={() => void micToggle()} disabled={busy && status !== 'speaking'} />
        {busy ? <Btn label="DURDUR" kind="danger" onPress={() => void stopReply()} /> : null}
      </View>
    </View>
  );

  const info = (
    <View style={{ flex: 1 }}>
      <Panel title="Durum">
        <Row label="Sohbet modeli" value={llm ? `${llm.name} ${llm.quant ?? ''}` : '—'} color={llmOk ? C.ok : C.warn} />
        <Row label="Belleğe yüklü" value={loaded ? 'Evet' : 'Hayır'} />
        <Row label="Ses tanıma" value={sttOk ? 'Hazır' : 'Model indirilmedi'} color={sttOk ? C.ok : C.warn} />
        <Row label="RAM" value={hw ? `${gb(hw.totalRamBytes)} (kullanılabilir ~${gb(hw.usableRamBytes)})` : '—'} />
        <Row label="Boş depolama" value={gb(hw?.freeDiskBytes ?? null)} />
      </Panel>
      <View style={{ gap: S.sm }}>
        {!llmOk ? <Btn label="MODEL İNDİR" onPress={() => go('models')} /> : null}
        {llmOk && !loaded ? <Btn label="MODELİ YÜKLE" onPress={() => void warmUp()} disabled={busy} /> : null}
        <Btn label="YAZILI SOHBET" kind="ghost" onPress={() => go('chat')} />
      </View>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }}>
      <Header title="JARVIS" />
      {landscape ? (
        <View style={{ flexDirection: 'row', gap: S.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>{core}</View>
          {info}
        </View>
      ) : (
        <View style={{ gap: S.lg }}>
          {core}
          {info}
        </View>
      )}
    </ScrollView>
  );
}
