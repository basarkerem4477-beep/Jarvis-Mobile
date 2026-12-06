import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { C, S } from '../theme';
import { getState, useStore } from '../state/store';
import { Btn, Header } from '../ui/Hud';
import { micToggle, newChat, openChat, sendUserText, stopReply } from '../services/assistant';
import { deleteConversation, listConversations } from '../db/database';

export default function Chat() {
  const messages = useStore((s) => s.messages);
  const streaming = useStore((s) => s.streamingText);
  const status = useStore((s) => s.status);
  const [text, setText] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [convs, setConvs] = useState<{ id: number; title: string; updated_at: number }[]>([]);
  const listRef = useRef<FlatList>(null);

  const busy = status === 'thinking' || status === 'loading';
  const listening = status === 'listening';

  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [messages.length, streaming]);

  const refreshHistory = async () => setConvs(await listConversations());

  const send = () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    void sendUserText(t);
  };

  const data = [
    ...messages.map((m) => ({ key: String(m.id), role: m.role, content: m.content })),
    ...(streaming ? [{ key: 'stream', role: 'assistant' as const, content: streaming }] : []),
  ];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingHorizontal: S.lg, paddingTop: S.sm }}>
        <Header
          title="SOHBET"
          right={
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Btn small kind="ghost" label="GEÇMİŞ" onPress={() => { setShowHistory((v) => !v); void refreshHistory(); }} />
              <Btn small label="YENİ" onPress={() => void newChat()} disabled={busy} />
            </View>
          }
        />
      </View>

      {showHistory ? (
        <View style={{ paddingHorizontal: S.lg, maxHeight: 220 }}>
          <FlatList
            data={convs}
            keyExtractor={(c) => String(c.id)}
            ListEmptyComponent={<Text style={{ color: C.dim }}>Kayıtlı sohbet yok.</Text>}
            renderItem={({ item }) => (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: S.sm }}>
                <Pressable style={{ flex: 1 }} onPress={() => { void openChat(item.id); setShowHistory(false); }}>
                  <Text style={{ color: item.id === getState().conversationId ? C.cyan : C.text }} numberOfLines={1}>{item.title}</Text>
                  <Text style={{ color: C.dim, fontSize: 11 }}>{new Date(item.updated_at).toLocaleString('tr-TR')}</Text>
                </Pressable>
                <Btn small kind="danger" label="SİL" onPress={async () => { await deleteConversation(item.id); await refreshHistory(); if (item.id === getState().conversationId) await newChat(); }} />
              </View>
            )}
          />
        </View>
      ) : null}

      <FlatList
        ref={listRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: S.lg, gap: S.sm }}
        data={data}
        keyExtractor={(m) => m.key}
        ListEmptyComponent={<Text style={{ color: C.dim, textAlign: 'center', marginTop: 40 }}>Merhaba. Yaz ya da mikrofona basıp konuş.</Text>}
        renderItem={({ item }) => {
          const mine = item.role === 'user';
          return (
            <View
              style={{
                alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%', padding: S.md, borderRadius: 8,
                backgroundColor: mine ? 'rgba(30,155,255,0.22)' : C.panel, borderWidth: 1, borderColor: mine ? C.blue : C.line,
              }}
            >
              <Text selectable style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{item.content}</Text>
            </View>
          );
        }}
      />

      {busy && !streaming ? <Text style={{ color: C.cyan, textAlign: 'center', paddingBottom: 4 }}>JARVIS düşünüyor…</Text> : null}

      <View style={{ flexDirection: 'row', gap: S.sm, padding: S.md, alignItems: 'flex-end', borderTopWidth: 1, borderTopColor: C.line }}>
        <Btn small label={listening ? '■' : '🎤'} kind={listening ? 'danger' : 'ghost'} onPress={() => void micToggle()} disabled={busy} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Bir şey yaz…"
          placeholderTextColor={C.dim}
          multiline
          style={{ flex: 1, color: C.text, borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8, maxHeight: 110, backgroundColor: 'rgba(5,7,15,0.7)' }}
          onSubmitEditing={send}
        />
        {busy ? <Btn small kind="danger" label="DURDUR" onPress={() => void stopReply()} /> : <Btn small label="GÖNDER" onPress={send} disabled={!text.trim()} />}
      </View>
    </KeyboardAvoidingView>
  );
}
