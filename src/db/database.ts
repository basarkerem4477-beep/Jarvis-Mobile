import * as SQLite from 'expo-sqlite';
import type { ChatMsg, MemoryRow, NoteRow, ReminderRow, Role, TaskRow } from '../types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = init();
  return dbPromise;
}

async function init() {
  const db = await SQLite.openDatabaseAsync('jarvis.db');
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
      role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, id);
    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL,
      content TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
      body TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
      done INTEGER NOT NULL DEFAULT 0, due_at INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
      fire_at INTEGER NOT NULL, notification_id TEXT, done INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL);
  `);
  return db;
}

const now = () => Date.now();

// ---------- Ayarlar ----------
export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row ? row.value : null;
}
export async function setSetting(key: string, value: string) {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
}
export async function delSetting(key: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM settings WHERE key = ?', key);
}
export async function getJson<T>(key: string, fallback: T): Promise<T> {
  const v = await getSetting(key);
  if (!v) return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}
export async function setJson(key: string, value: unknown) {
  await setSetting(key, JSON.stringify(value));
}

// ---------- Sohbetler ----------
export async function createConversation(title = 'Yeni sohbet'): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync(
    'INSERT INTO conversations (title, created_at, updated_at) VALUES (?, ?, ?)',
    title, now(), now(),
  );
  return r.lastInsertRowId;
}
export async function listConversations() {
  const db = await getDb();
  return db.getAllAsync<{ id: number; title: string; updated_at: number }>(
    'SELECT id, title, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 100',
  );
}
export async function renameConversation(id: number, title: string) {
  const db = await getDb();
  await db.runAsync('UPDATE conversations SET title = ? WHERE id = ?', title, id);
}
export async function deleteConversation(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM messages WHERE conversation_id = ?', id);
  await db.runAsync('DELETE FROM conversations WHERE id = ?', id);
}
export async function addMessage(conversationId: number, role: Role, content: string): Promise<ChatMsg> {
  const db = await getDb();
  const t = now();
  const r = await db.runAsync(
    'INSERT INTO messages (conversation_id, role, content, created_at) VALUES (?, ?, ?, ?)',
    conversationId, role, content, t,
  );
  await db.runAsync('UPDATE conversations SET updated_at = ? WHERE id = ?', t, conversationId);
  return { id: r.lastInsertRowId, conversationId, role, content, createdAt: t };
}
export async function getMessages(conversationId: number): Promise<ChatMsg[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: number; conversation_id: number; role: Role; content: string; created_at: number;
  }>('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC', conversationId);
  return rows.map((r) => ({
    id: r.id, conversationId: r.conversation_id, role: r.role, content: r.content, createdAt: r.created_at,
  }));
}

// ---------- Hafıza (tercih / bilgi) ----------
export async function addMemory(kind: 'preference' | 'fact', content: string) {
  const db = await getDb();
  await db.runAsync('INSERT INTO memories (kind, content, created_at) VALUES (?, ?, ?)', kind, content.trim(), now());
}
export async function listMemories(): Promise<MemoryRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; kind: 'preference' | 'fact'; content: string; created_at: number }>(
    'SELECT * FROM memories ORDER BY id DESC',
  );
  return rows.map((r) => ({ id: r.id, kind: r.kind, content: r.content, createdAt: r.created_at }));
}
export async function updateMemory(id: number, content: string) {
  const db = await getDb();
  await db.runAsync('UPDATE memories SET content = ? WHERE id = ?', content.trim(), id);
}
export async function deleteMemory(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM memories WHERE id = ?', id);
}

// ---------- Notlar ----------
export async function addNote(title: string, body: string): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO notes (title, body, created_at) VALUES (?, ?, ?)', title.trim(), body.trim(), now());
  return r.lastInsertRowId;
}
export async function listNotes(): Promise<NoteRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; title: string; body: string; created_at: number }>(
    'SELECT * FROM notes ORDER BY id DESC',
  );
  return rows.map((r) => ({ id: r.id, title: r.title, body: r.body, createdAt: r.created_at }));
}
export async function deleteNote(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM notes WHERE id = ?', id);
}

// ---------- Görevler ----------
export async function addTask(title: string, dueAt: number | null = null): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync('INSERT INTO tasks (title, done, due_at, created_at) VALUES (?, 0, ?, ?)', title.trim(), dueAt, now());
  return r.lastInsertRowId;
}
export async function listTasks(): Promise<TaskRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; title: string; done: number; due_at: number | null; created_at: number }>(
    'SELECT * FROM tasks ORDER BY done ASC, id DESC',
  );
  return rows.map((r) => ({ id: r.id, title: r.title, done: r.done, dueAt: r.due_at, createdAt: r.created_at }));
}
export async function toggleTask(id: number) {
  const db = await getDb();
  await db.runAsync('UPDATE tasks SET done = 1 - done WHERE id = ?', id);
}
export async function deleteTask(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM tasks WHERE id = ?', id);
}

// ---------- Hatırlatıcılar ----------
export async function addReminder(title: string, fireAt: number, notificationId: string | null): Promise<number> {
  const db = await getDb();
  const r = await db.runAsync(
    'INSERT INTO reminders (title, fire_at, notification_id, done, created_at) VALUES (?, ?, ?, 0, ?)',
    title.trim(), fireAt, notificationId, now(),
  );
  return r.lastInsertRowId;
}
export async function listReminders(): Promise<ReminderRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; title: string; fire_at: number; done: number }>(
    'SELECT id, title, fire_at, done FROM reminders ORDER BY fire_at ASC',
  );
  return rows.map((r) => ({ id: r.id, title: r.title, fireAt: r.fire_at, done: r.done }));
}
export async function deleteReminder(id: number): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ notification_id: string | null }>(
    'SELECT notification_id FROM reminders WHERE id = ?', id,
  );
  await db.runAsync('DELETE FROM reminders WHERE id = ?', id);
  return row ? row.notification_id : null;
}

// ---------- Bağlam için ilgili bilgileri seç ----------
const STOP = new Set(['ve', 'bir', 'bu', 'şu', 'için', 'ile', 'mi', 'mı', 'mu', 'mü', 'ne', 'ben', 'sen', 'da', 'de', 'ki', 'çok']);

function tokens(s: string): string[] {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Kullanıcı mesajıyla ilgili tercih/bilgi/not satırlarını seçer (tüm geçmişi göndermemek için). */
export async function selectRelevantContext(query: string, limit = 6): Promise<string[]> {
  const q = new Set(tokens(query));
  const mem = await listMemories();
  const notes = await listNotes();
  const pool: { text: string; score: number }[] = [];
  for (const m of mem) {
    const t = tokens(m.content);
    const hit = t.filter((w) => q.has(w)).length;
    // Tercihler her zaman biraz öncelikli
    pool.push({ text: (m.kind === 'preference' ? 'Tercih: ' : 'Bilgi: ') + m.content, score: hit + (m.kind === 'preference' ? 0.5 : 0) });
  }
  for (const n of notes.slice(0, 50)) {
    const t = tokens(n.title + ' ' + n.body);
    const hit = t.filter((w) => q.has(w)).length;
    if (hit > 0) pool.push({ text: `Not "${n.title}": ${n.body.slice(0, 160)}`, score: hit });
  }
  return pool
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((p) => p.text);
}

/** Hafızayı tamamen siler (sohbetler, notlar, görevler, hatırlatıcılar, bilgiler). Ayarlar korunur. */
export async function wipeAllUserData() {
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM messages; DELETE FROM conversations; DELETE FROM memories;
    DELETE FROM notes; DELETE FROM tasks; DELETE FROM reminders;
  `);
}
