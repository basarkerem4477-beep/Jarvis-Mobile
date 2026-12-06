import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { S } from '../theme';
import { useStore, setState } from '../state/store';
import { Btn, Header, Panel, Row } from '../ui/Hud';
import { gb, getBatteryText } from '../services/hardware';
import { unloadModel } from '../services/llm';
import { byId } from '../services/models';
import { analyzeHardware } from '../services/hardware';

export default function System() {
  const hw = useStore((s) => s.hardware);
  const loaded = useStore((s) => s.loadedLlm);
  const [batt, setBatt] = useState('…');

  useEffect(() => {
    void getBatteryText().then(setBatt);
  }, []);

  const refresh = async () => {
    setState({ hardware: await analyzeHardware() });
    setBatt(await getBatteryText());
  };

  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }}>
      <Header title="SİSTEM" />
      <Panel title="Cihaz">
        <Row label="Cihaz" value={hw?.deviceName ?? '—'} />
        <Row label="İşletim sistemi" value={hw?.os ?? '—'} />
        <Row label="İşlemci mimarisi" value={hw?.cpuArchs.join(', ') || 'Bilinmiyor'} />
        <Row label="Pil" value={batt} />
      </Panel>
      <Panel title="Bellek (RAM)">
        <Row label="Toplam RAM" value={gb(hw?.totalRamBytes ?? null)} />
        <Row label="Erişilebilir (tahmin)" value={gb(hw?.usableRamBytes ?? null)} />
        <Row label="Yüklü model" value={loaded ? byId(loaded)?.name ?? loaded : 'Yok'} />
      </Panel>
      <Panel title="Depolama">
        <Row label="Toplam" value={gb(hw?.totalDiskBytes ?? null)} />
        <Row label="Boş" value={gb(hw?.freeDiskBytes ?? null)} />
      </Panel>
      <Panel title="Donanım hızlandırma">
        {(hw?.accel ?? []).map((a) => <Row key={a} label="•" value={a} />)}
      </Panel>
      <View style={{ gap: S.sm }}>
        <Btn label="YENİLE" kind="ghost" onPress={() => void refresh()} />
        <Btn
          label="MODELİ BELLEKTEN ÇIKAR"
          disabled={!loaded}
          onPress={async () => {
            await unloadModel();
            setState({ loadedLlm: null });
          }}
        />
      </View>
    </ScrollView>
  );
}
