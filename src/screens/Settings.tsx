import React from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { C, S } from '../theme';
import { useStore } from '../state/store';
import { Btn, Header, Panel } from '../ui/Hud';
import { changeSetting } from '../services/assistant';
import { piperError, resetPiperFailure, speak } from '../services/tts';
import { byId } from '../services/models';

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: S.md }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontSize: 15 }}>{label}</Text>
        {hint ? <Text style={{ color: C.dim, fontSize: 12 }}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.blue, false: '#223' }} thumbColor={value ? C.cyan : '#889'} />
    </View>
  );
}

export default function Settings() {
  const s = useStore((s) => s.settings);
  const installed = useStore((st) => st.installed);
  const piperInstalled = !!installed['piper-tr-fettah-medium'];
  const err = piperError();

  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }}>
      <Header title="AYARLAR" />

      <Panel title="Ses">
        <Toggle label="Yanıtları sesli oku" hint="Kapalıyken yalnızca mikrofonla sorduğunda sesli yanıt verir." value={s.autoSpeak} onChange={(v) => void changeSetting({ autoSpeak: v })} />
        <Text style={{ color: C.dim, fontSize: 12, marginTop: 6 }}>Ses motoru</Text>
        <View style={{ flexDirection: 'row', gap: S.sm, marginVertical: S.sm }}>
          <Btn small kind={s.ttsEngine === 'piper' ? 'primary' : 'ghost'} label="PIPER (ÇEVRİMDIŞI)" disabled={!piperInstalled} onPress={() => { resetPiperFailure(); void changeSetting({ ttsEngine: 'piper' }); }} />
          <Btn small kind={s.ttsEngine === 'system' ? 'primary' : 'ghost'} label="TELEFON SESİ" onPress={() => void changeSetting({ ttsEngine: 'system' })} />
        </View>
        {!piperInstalled ? <Text style={{ color: C.dim, fontSize: 12 }}>Piper için önce "Model" ekranından ses modelini indir.</Text> : null}
        {err ? <Text style={{ color: C.warn, fontSize: 12 }}>Piper başlatılamadı, telefon sesi kullanılıyor: {err}</Text> : null}
        <View style={{ marginTop: S.sm }}>
          <Btn small kind="ghost" label="SESİ DENE" onPress={() => void speak('Merhaba, ben Jarvis. Çevrimdışı çalışıyorum.', s.ttsEngine)} />
        </View>
      </Panel>

      <Panel title="Yapay zekâ">
        <Toggle label="GPU hızlandırmayı dene" hint="iPhone'da Metal. Android'de yalnızca Qualcomm Adreno 700+. Sorun olursa kapat; kendiliğinden CPU'ya düşer." value={s.useGpu} onChange={(v) => void changeSetting({ useGpu: v })} />
        <Toggle label="Arka planda modeli bırak" hint="3 dakika arka planda kalınca belleği boşaltır, pil ve RAM tasarrufu." value={s.unloadInBackground} onChange={(v) => void changeSetting({ unloadInBackground: v })} />
        <Text style={{ color: C.dim, fontSize: 12, marginTop: 6 }}>Bağlam uzunluğu (değişince model yeniden yüklenir)</Text>
        <View style={{ flexDirection: 'row', gap: S.sm, marginVertical: S.sm }}>
          {[1024, 2048, 4096].map((n) => (
            <Btn key={n} small kind={s.nCtx === n ? 'primary' : 'ghost'} label={String(n)} onPress={() => void changeSetting({ nCtx: n })} />
          ))}
        </View>
        <Text style={{ color: C.dim, fontSize: 12 }}>En uzun yanıt (kelime parçası)</Text>
        <View style={{ flexDirection: 'row', gap: S.sm, marginVertical: S.sm }}>
          {[128, 256, 384, 768].map((n) => (
            <Btn key={n} small kind={s.maxTokens === n ? 'primary' : 'ghost'} label={String(n)} onPress={() => void changeSetting({ maxTokens: n })} />
          ))}
        </View>
        <Text style={{ color: C.dim, fontSize: 12 }}>
          Sohbet modeli: {s.activeLlm ? byId(s.activeLlm)?.name : '—'} · Ses tanıma: {s.activeStt ? byId(s.activeStt)?.name : '—'}
        </Text>
      </Panel>

      <Panel title="Gizlilik">
        <Text style={{ color: C.text, fontSize: 13, lineHeight: 19 }}>
          Sohbetler, notlar ve hafıza yalnızca bu telefonda saklanır. Yapay zekâ, ses tanıma ve seslendirme cihazda çalışır;
          uzak bir yapay zekâ servisine bağlanılmaz. İnternet yalnızca model dosyalarını indirirken kullanılır.
        </Text>
      </Panel>
    </ScrollView>
  );
}
