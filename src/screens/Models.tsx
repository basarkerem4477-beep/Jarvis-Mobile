import React from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { C, S } from '../theme';
import { useStore } from '../state/store';
import { Btn, Header, Panel, Row } from '../ui/Hud';
import { CATALOG, compat, ofKind, recommendLlm, recommendStt } from '../services/models';
import { mb } from '../services/hardware';
import { pause, removeModel, selectModel, startDownload, warmUp } from '../services/assistant';
import { clearLoadFailure } from '../services/models';
import type { CatalogEntry } from '../types';

function Card({ entry, recommended }: { entry: CatalogEntry; recommended: boolean }) {
  const hw = useStore((s) => s.hardware);
  const hist = useStore((s) => s.loadHistory);
  const installed = useStore((s) => s.installed[entry.id]);
  const dl = useStore((s) => s.downloads[entry.id]);
  const settings = useStore((s) => s.settings);
  const loadedLlm = useStore((s) => s.loadedLlm);

  const c = compat(entry, hw, hist, settings.nCtx);
  const color = c.fit === 'ok' ? C.ok : c.fit === 'tight' ? C.warn : c.fit === 'no' ? C.danger : C.dim;
  const active = (entry.kind === 'llm' && settings.activeLlm === entry.id) || (entry.kind === 'stt' && settings.activeStt === entry.id);
  const downloading = dl && (dl.state === 'downloading' || dl.state === 'checking' || dl.state === 'verifying');

  return (
    <Panel style={active ? { borderColor: C.cyan } : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: C.text, fontSize: 16, fontWeight: '700', flex: 1 }}>{entry.name}</Text>
        {recommended ? <Text style={{ color: C.ok, fontSize: 11, letterSpacing: 1 }}>ÖNERİLEN</Text> : null}
      </View>
      {entry.note ? <Text style={{ color: C.dim, fontSize: 12, marginBottom: 6 }}>{entry.note}</Text> : null}
      <Row label="Parametre" value={entry.params} />
      <Row label="İndirme boyutu" value={mb(entry.approxBytes)} />
      <Row label="Tahmini bellek" value={mb(c.needBytes)} />
      <Row label="Cihaz uyumu" value={c.label} color={color} />
      <Row label="Lisans" value={entry.license} />
      <Row
        label="Durum"
        value={installed ? `Kurulu (${installed.verified === 'sha256' ? 'SHA-256 ✓' : 'boyut ✓'})${active ? ' · seçili' : ''}` : dl?.message ?? (dl?.state === 'paused' ? 'Duraklatıldı' : 'İndirilmedi')}
        color={installed ? C.ok : dl?.state === 'error' ? C.danger : C.text}
      />
      {downloading || dl?.state === 'paused' ? (
        <View style={{ height: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 3, marginVertical: 6 }}>
          <View style={{ height: 6, width: `${Math.round((dl?.progress ?? 0) * 100)}%`, backgroundColor: C.cyan, borderRadius: 3 }} />
        </View>
      ) : null}
      {downloading ? <Text style={{ color: C.dim, fontSize: 12 }}>%{Math.round((dl?.progress ?? 0) * 100)} {dl?.message ?? ''}</Text> : null}

      <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.sm, flexWrap: 'wrap' }}>
        {!installed && !downloading ? (
          <Btn small label={dl?.state === 'paused' ? 'DEVAM ET' : 'İNDİR'} onPress={() => void startDownload(entry)} />
        ) : null}
        {downloading && entry.file ? <Btn small kind="ghost" label="DURAKLAT" onPress={() => void pause(entry)} /> : null}
        {installed && entry.kind !== 'tts' && !active ? <Btn small label="SEÇ" onPress={() => void selectModel(entry)} /> : null}
        {installed && entry.kind === 'llm' && active && loadedLlm !== entry.id ? <Btn small label="YÜKLE" onPress={() => void warmUp()} /> : null}
        {hist[entry.id] === 'fail' ? <Btn small kind="ghost" label="TEKRAR DENE" onPress={() => void clearLoadFailure(entry.id).then(() => selectModel(entry))} /> : null}
        {installed ? (
          <Btn
            small
            kind="danger"
            label="SİL"
            onPress={() =>
              Alert.alert('Modeli sil', `${entry.name} cihazdan silinsin mi?`, [
                { text: 'Vazgeç', style: 'cancel' },
                { text: 'Sil', style: 'destructive', onPress: () => void removeModel(entry) },
              ])
            }
          />
        ) : null}
      </View>
    </Panel>
  );
}

export default function Models() {
  const hw = useStore((s) => s.hardware);
  const hist = useStore((s) => s.loadHistory);
  const nCtx = useStore((s) => s.settings.nCtx);
  const recLlm = recommendLlm(hw, hist, nCtx).id;
  const recStt = recommendStt(hw).id;

  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }}>
      <Header title="MODELLER" />
      <Text style={{ color: C.dim, marginBottom: S.md, fontSize: 13 }}>
        İnternet yalnızca indirme sırasında gerekir. İndirdikten sonra yapay zekâ tamamen çevrimdışı çalışır.
        Dosyalar Hugging Face'ten indirilir; boyut ve (mümkünse) SHA-256 ile doğrulanır.
      </Text>

      <Text style={{ color: C.cyan, letterSpacing: 2, fontSize: 12, marginBottom: S.sm }}>SOHBET MODELİ (QWEN 3.5)</Text>
      {ofKind('llm').map((m) => <Card key={m.id} entry={m} recommended={m.id === recLlm} />)}

      <Text style={{ color: C.cyan, letterSpacing: 2, fontSize: 12, marginVertical: S.sm }}>SES TANIMA (WHISPER, ÇOK DİLLİ)</Text>
      {ofKind('stt').map((m) => <Card key={m.id} entry={m} recommended={m.id === recStt} />)}

      <Text style={{ color: C.cyan, letterSpacing: 2, fontSize: 12, marginVertical: S.sm }}>SESLENDİRME (PIPER · SHERPA-ONNX)</Text>
      {ofKind('tts').map((m) => <Card key={m.id} entry={m} recommended={false} />)}
      <Text style={{ color: C.dim, fontSize: 12 }}>Toplam {CATALOG.length} model kayıtlı.</Text>
    </ScrollView>
  );
}
