import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { C, S } from '../theme';
import { Btn, Header, Panel } from '../ui/Hud';
import { addMemory, deleteMemory, listMemories, updateMemory, wipeAllUserData, createConversation } from '../db/database';
import { setState } from '../state/store';
import type { MemoryRow } from '../types';

export default function Memory() {
  const [rows, setRows] = useState<MemoryRow[]>([]);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<'preference' | 'fact'>('fact');
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => setRows(await listMemories()), []);
  useEffect(() => {
    void load();
  }, [load]);

  const wipe = () =>
    Alert.alert(
      'Tüm hafızayı sil',
      'Sohbetler, notlar, görevler, hatırlatıcılar ve kayıtlı bilgiler kalıcı olarak silinecek. Bu işlem geri alınamaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Hepsini sil',
          style: 'destructive',
          onPress: async () => {
            await wipeAllUserData();
            const id = await createConversation();
            setState({ conversationId: id, messages: [], streamingText: '' });
            await load();
          },
        },
      ],
    );

  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Header title="HAFIZA" />
      <Text style={{ color: C.dim, fontSize: 13, marginBottom: S.md }}>
        JARVIS'in senin hakkında hatırladıkları burada. Hepsi yalnızca bu telefonda saklanır. İstediğin zaman düzenle veya sil.
      </Text>

      <Panel title="Yeni kayıt">
        <View style={{ flexDirection: 'row', gap: S.sm, marginBottom: S.sm }}>
          <Btn small kind={kind === 'fact' ? 'primary' : 'ghost'} label="BİLGİ" onPress={() => setKind('fact')} />
          <Btn small kind={kind === 'preference' ? 'primary' : 'ghost'} label="TERCİH" onPress={() => setKind('preference')} />
        </View>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={kind === 'fact' ? 'Örn: Kızımın adı Elif' : 'Örn: Kısa yanıtları severim'}
          placeholderTextColor={C.dim}
          style={{ color: C.text, borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: 10, backgroundColor: 'rgba(5,7,15,0.7)' }}
        />
        <View style={{ marginTop: S.sm }}>
          <Btn small label="KAYDET" disabled={!text.trim()} onPress={async () => { await addMemory(kind, text); setText(''); await load(); }} />
        </View>
      </Panel>

      {rows.length === 0 ? <Text style={{ color: C.dim }}>Henüz kayıt yok.</Text> : null}
      {rows.map((r) => (
        <Panel key={r.id}>
          <Text style={{ color: C.cyan, fontSize: 11, letterSpacing: 1.5 }}>{r.kind === 'preference' ? 'TERCİH' : 'BİLGİ'}</Text>
          {editing === r.id ? (
            <>
              <TextInput value={draft} onChangeText={setDraft} style={{ color: C.text, borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: 8, marginVertical: 6 }} />
              <View style={{ flexDirection: 'row', gap: S.sm }}>
                <Btn small label="KAYDET" onPress={async () => { await updateMemory(r.id, draft); setEditing(null); await load(); }} />
                <Btn small kind="ghost" label="VAZGEÇ" onPress={() => setEditing(null)} />
              </View>
            </>
          ) : (
            <>
              <Text style={{ color: C.text, marginVertical: 6 }}>{r.content}</Text>
              <View style={{ flexDirection: 'row', gap: S.sm }}>
                <Btn small kind="ghost" label="DÜZENLE" onPress={() => { setEditing(r.id); setDraft(r.content); }} />
                <Btn small kind="danger" label="SİL" onPress={async () => { await deleteMemory(r.id); await load(); }} />
              </View>
            </>
          )}
        </Panel>
      ))}

      <View style={{ marginTop: S.lg }}>
        <Btn kind="danger" label="TÜM VERİLERİ SİL" onPress={wipe} />
      </View>
    </ScrollView>
  );
}
