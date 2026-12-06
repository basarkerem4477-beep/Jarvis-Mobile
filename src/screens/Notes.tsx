import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { C, S } from '../theme';
import { Btn, Header, Panel } from '../ui/Hud';
import {
  addNote, addTask, deleteNote, deleteReminder, deleteTask, listNotes, listReminders, listTasks, toggleTask,
} from '../db/database';
import type { NoteRow, ReminderRow, TaskRow } from '../types';

type Sub = 'notes' | 'tasks' | 'reminders';

const input = {
  color: C.text, borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingHorizontal: 12,
  paddingVertical: 8, backgroundColor: 'rgba(5,7,15,0.7)',
} as const;

export default function Notes() {
  const [sub, setSub] = useState<Sub>('notes');
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [rems, setRems] = useState<ReminderRow[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const load = useCallback(async () => {
    setNotes(await listNotes());
    setTasks(await listTasks());
    setRems(await listReminders());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Header title="NOTLAR" />
      <View style={{ flexDirection: 'row', gap: S.sm, marginBottom: S.md }}>
        <Btn small kind={sub === 'notes' ? 'primary' : 'ghost'} label="NOTLAR" onPress={() => setSub('notes')} />
        <Btn small kind={sub === 'tasks' ? 'primary' : 'ghost'} label="GÖREVLER" onPress={() => setSub('tasks')} />
        <Btn small kind={sub === 'reminders' ? 'primary' : 'ghost'} label="HATIRLATICILAR" onPress={() => setSub('reminders')} />
      </View>

      {sub === 'notes' ? (
        <>
          <Panel title="Yeni not">
            <TextInput style={input} placeholder="Başlık" placeholderTextColor={C.dim} value={title} onChangeText={setTitle} />
            <TextInput style={[input, { marginTop: S.sm, minHeight: 70 }]} placeholder="Not" placeholderTextColor={C.dim} multiline value={body} onChangeText={setBody} />
            <View style={{ marginTop: S.sm }}>
              <Btn small label="KAYDET" disabled={!title.trim() || !body.trim()} onPress={async () => { await addNote(title, body); setTitle(''); setBody(''); await load(); }} />
            </View>
          </Panel>
          {notes.length === 0 ? <Text style={{ color: C.dim }}>Henüz not yok.</Text> : null}
          {notes.map((n) => (
            <Panel key={n.id}>
              <Text style={{ color: C.text, fontWeight: '700' }}>{n.title}</Text>
              <Text style={{ color: C.dim, marginVertical: 4 }}>{n.body}</Text>
              <Btn small kind="danger" label="SİL" onPress={async () => { await deleteNote(n.id); await load(); }} />
            </Panel>
          ))}
        </>
      ) : null}

      {sub === 'tasks' ? (
        <>
          <Panel title="Yeni görev">
            <TextInput style={input} placeholder="Görev" placeholderTextColor={C.dim} value={title} onChangeText={setTitle} />
            <View style={{ marginTop: S.sm }}>
              <Btn small label="EKLE" disabled={!title.trim()} onPress={async () => { await addTask(title); setTitle(''); await load(); }} />
            </View>
          </Panel>
          {tasks.length === 0 ? <Text style={{ color: C.dim }}>Görev yok.</Text> : null}
          {tasks.map((t) => (
            <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <Pressable onPress={async () => { await toggleTask(t.id); await load(); }} style={{ flex: 1 }}>
                <Text style={{ color: t.done ? C.dim : C.text, textDecorationLine: t.done ? 'line-through' : 'none' }}>
                  {t.done ? '☑ ' : '☐ '}{t.title}
                </Text>
              </Pressable>
              <Btn small kind="danger" label="SİL" onPress={async () => { await deleteTask(t.id); await load(); }} />
            </View>
          ))}
        </>
      ) : null}

      {sub === 'reminders' ? (
        <>
          <Text style={{ color: C.dim, marginBottom: S.md, fontSize: 13 }}>
            Hatırlatıcı kurmak için sohbette şunu yaz: “10 dakika sonra su içmeyi hatırlat”. Bildirim izni gerekir.
          </Text>
          {rems.length === 0 ? <Text style={{ color: C.dim }}>Hatırlatıcı yok.</Text> : null}
          {rems.map((r) => (
            <Panel key={r.id}>
              <Text style={{ color: C.text, fontWeight: '700' }}>{r.title}</Text>
              <Text style={{ color: r.fireAt < Date.now() ? C.dim : C.cyan, marginVertical: 4 }}>
                {new Date(r.fireAt).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}
                {r.fireAt < Date.now() ? ' (geçti)' : ''}
              </Text>
              <Btn
                small
                kind="danger"
                label="İPTAL ET"
                onPress={async () => {
                  const nid = await deleteReminder(r.id);
                  if (nid) {
                    try {
                      await Notifications.cancelScheduledNotificationAsync(nid);
                    } catch {
                      /* zaten tetiklenmiş olabilir */
                    }
                  }
                  await load();
                }}
              />
            </Panel>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}
