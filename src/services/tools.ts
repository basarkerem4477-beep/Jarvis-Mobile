/**
 * Telefon araçları.
 * Yapay zekâ modeli ASLA doğrudan sistem komutu çalıştırmaz. Model yalnızca
 * aşağıdaki ÖNCEDEN TANIMLI araçlardan birini JSON ile ister. Her istek:
 *   1) araç adı listede mi,  2) bağımsız değişkenler geçerli mi  kontrol edilir,
 *   3) hassas ise kullanıcıdan onay alınır.  Geçersiz/belirsiz istekler reddedilir.
 */
import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Calendar from 'expo-calendar';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Device from 'expo-device';
import {
  addNote, listNotes, addTask, listTasks, addReminder, addMemory,
} from '../db/database';
import { getBatteryText, gb } from './hardware';
import { freeDisk, totalDisk } from './fs';
import { confirmAction } from '../state/store';

export interface ToolResult {
  ok: boolean;
  message: string; // kullanıcıya gösterilecek Türkçe sonuç
}

type Args = Record<string, unknown>;

interface ToolDef {
  description: string; // modele gösterilen kısa açıklama
  sensitive: boolean;
  validate: (a: Args) => string | null; // hata metni veya null
  run: (a: Args) => Promise<ToolResult>;
}

const isStr = (v: unknown, max = 500): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isNum = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

let channelReady = false;
async function ensureNotifications(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  let granted = cur.granted;
  if (!granted) granted = (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return false;
  if (Platform.OS === 'android' && !channelReady) {
    await Notifications.setNotificationChannelAsync('jarvis', {
      name: 'JARVIS hatırlatıcıları',
      importance: Notifications.AndroidImportance.HIGH,
    });
    channelReady = true;
  }
  return true;
}

export function setupNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function scheduleAt(title: string, body: string, when: Date): Promise<string> {
  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'jarvis' } as any,
  });
}

function fmt(d: Date) {
  return d.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
}

/** "minutes" (şimdiden dakika) veya "at" (ISO tarih) alır. */
function resolveWhen(a: Args): Date | null {
  if (typeof a.minutes === 'number') return new Date(Date.now() + a.minutes * 60_000);
  if (typeof a.at === 'string') {
    const d = new Date(a.at);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

const whenValidate = (a: Args): string | null => {
  const hasM = a.minutes !== undefined;
  const hasAt = a.at !== undefined;
  if (hasM === hasAt) return 'Ya "minutes" ya da "at" verilmeli.';
  if (hasM && !isNum(a.minutes, 1, 60 * 24 * 365)) return '"minutes" geçersiz.';
  if (hasAt) {
    const d = resolveWhen(a);
    if (!d) return '"at" geçerli bir tarih değil.';
    if (d.getTime() < Date.now() - 60_000) return 'Tarih geçmişte.';
  }
  return null;
};

export const TOOLS: Record<string, ToolDef> = {
  create_note: {
    description: 'Not kaydeder. args: {"title": string, "body": string}',
    sensitive: false,
    validate: (a) => (isStr(a.title, 120) && isStr(a.body, 4000) ? null : 'title ve body gerekli.'),
    run: async (a) => {
      await addNote(a.title as string, a.body as string);
      return { ok: true, message: `Not kaydedildi: "${a.title}".` };
    },
  },
  list_notes: {
    description: 'Son notları listeler. args: {}',
    sensitive: false,
    validate: () => null,
    run: async () => {
      const n = (await listNotes()).slice(0, 5);
      return { ok: true, message: n.length ? n.map((x) => `• ${x.title}`).join('\n') : 'Henüz not yok.' };
    },
  },
  create_task: {
    description: 'Görev ekler. args: {"title": string}',
    sensitive: false,
    validate: (a) => (isStr(a.title, 200) ? null : 'title gerekli.'),
    run: async (a) => {
      await addTask(a.title as string);
      return { ok: true, message: `Görev eklendi: "${a.title}".` };
    },
  },
  list_tasks: {
    description: 'Açık görevleri listeler. args: {}',
    sensitive: false,
    validate: () => null,
    run: async () => {
      const t = (await listTasks()).filter((x) => !x.done).slice(0, 8);
      return { ok: true, message: t.length ? t.map((x) => `• ${x.title}`).join('\n') : 'Açık görev yok.' };
    },
  },
  create_reminder: {
    description: 'Hatırlatıcı kurar. args: {"title": string, "minutes": number} veya {"title": string, "at": "ISO tarih"}',
    sensitive: false,
    validate: (a) => (isStr(a.title, 200) ? whenValidate(a) : 'title gerekli.'),
    run: async (a) => {
      const when = resolveWhen(a)!;
      if (!(await ensureNotifications())) {
        return { ok: false, message: 'Bildirim izni verilmedi. Hatırlatıcı kurulamadı.' };
      }
      const id = await scheduleAt('JARVIS hatırlatıcı', a.title as string, when);
      await addReminder(a.title as string, when.getTime(), id);
      return { ok: true, message: `Hatırlatıcı kuruldu: "${a.title}" — ${fmt(when)}.` };
    },
  },
  set_timer: {
    description: 'Zamanlayıcı kurar. args: {"seconds": number, "label": string}',
    sensitive: false,
    validate: (a) => (isNum(a.seconds, 1, 86400) ? null : '"seconds" 1 ile 86400 arasında olmalı.'),
    run: async (a) => {
      const secs = a.seconds as number;
      const label = isStr(a.label, 80) ? (a.label as string) : 'Zamanlayıcı';
      if (Platform.OS === 'android') {
        try {
          await IntentLauncher.startActivityAsync('android.intent.action.SET_TIMER', {
            extra: {
              'android.intent.extra.alarm.LENGTH': Math.round(secs),
              'android.intent.extra.alarm.MESSAGE': label,
              'android.intent.extra.alarm.SKIP_UI': false,
            },
          });
          return { ok: true, message: `Zamanlayıcı saat uygulamasına gönderildi: ${Math.round(secs)} sn.` };
        } catch {
          /* saat uygulaması yoksa bildirime düş */
        }
      }
      if (!(await ensureNotifications())) return { ok: false, message: 'Bildirim izni verilmedi.' };
      const when = new Date(Date.now() + secs * 1000);
      const id = await scheduleAt('JARVIS zamanlayıcı', label, when);
      await addReminder(label, when.getTime(), id);
      return { ok: true, message: `Zamanlayıcı kuruldu (${Math.round(secs)} sn). Süre dolunca bildirim gelecek.` };
    },
  },
  set_alarm: {
    description: 'Alarm kurar. args: {"hour": 0-23, "minute": 0-59, "label": string}',
    sensitive: true,
    validate: (a) => (isNum(a.hour, 0, 23) && isNum(a.minute, 0, 59) ? null : 'hour/minute geçersiz.'),
    run: async (a) => {
      const label = isStr(a.label, 80) ? (a.label as string) : 'JARVIS alarmı';
      if (Platform.OS === 'android') {
        try {
          await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
            extra: {
              'android.intent.extra.alarm.HOUR': a.hour,
              'android.intent.extra.alarm.MINUTES': a.minute,
              'android.intent.extra.alarm.MESSAGE': label,
              'android.intent.extra.alarm.SKIP_UI': false,
            },
          });
          return { ok: true, message: 'Alarm, saat uygulamasına gönderildi. Orada onaylaman gerekebilir.' };
        } catch {
          return { ok: false, message: 'Saat uygulaması alarm isteğini kabul etmedi.' };
        }
      }
      // iOS üçüncü taraf uygulamaların sistem alarmı kurmasına izin vermez; bunu açıkça söylüyoruz.
      const now = new Date();
      const when = new Date(now.getFullYear(), now.getMonth(), now.getDate(), a.hour as number, a.minute as number);
      if (when.getTime() < now.getTime()) when.setDate(when.getDate() + 1);
      if (!(await ensureNotifications())) return { ok: false, message: 'Bildirim izni verilmedi.' };
      const id = await scheduleAt('JARVIS alarm', label, when);
      await addReminder(label, when.getTime(), id);
      return {
        ok: true,
        message: `iOS sistem alarmı kurmaya izin vermiyor. Bunun yerine ${fmt(when)} için bildirimli hatırlatıcı kurdum.`,
      };
    },
  },
  send_notification: {
    description: 'Hemen yerel bildirim gösterir. args: {"title": string, "body": string}',
    sensitive: false,
    validate: (a) => (isStr(a.title, 100) && isStr(a.body, 300) ? null : 'title ve body gerekli.'),
    run: async (a) => {
      if (!(await ensureNotifications())) return { ok: false, message: 'Bildirim izni verilmedi.' };
      await Notifications.scheduleNotificationAsync({
        content: { title: a.title as string, body: a.body as string },
        trigger: null,
      });
      return { ok: true, message: 'Bildirim gönderildi.' };
    },
  },
  create_calendar_event: {
    description: 'Takvime etkinlik ekler. args: {"title": string, "at": "ISO tarih", "duration_minutes": number}',
    sensitive: true,
    validate: (a) => {
      if (!isStr(a.title, 150)) return 'title gerekli.';
      const d = typeof a.at === 'string' ? new Date(a.at) : null;
      if (!d || Number.isNaN(d.getTime())) return '"at" geçersiz.';
      if (a.duration_minutes !== undefined && !isNum(a.duration_minutes, 5, 1440)) return 'duration_minutes geçersiz.';
      return null;
    },
    run: async (a) => {
      const perm = await Calendar.requestCalendarPermissionsAsync();
      if (!perm.granted) return { ok: false, message: 'Takvim izni verilmedi.' };
      const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const target = cals.find((c) => c.allowsModifications && (c as any).isPrimary) ?? cals.find((c) => c.allowsModifications);
      if (!target) return { ok: false, message: 'Yazılabilir bir takvim bulunamadı.' };
      const start = new Date(a.at as string);
      const end = new Date(start.getTime() + ((a.duration_minutes as number) ?? 60) * 60_000);
      await Calendar.createEventAsync(target.id, { title: a.title as string, startDate: start, endDate: end });
      return { ok: true, message: `Takvime eklendi: "${a.title}" — ${fmt(start)}.` };
    },
  },
  open_app: {
    description:
      'Uygulama açar. args: {"target": "ayarlar" | "harita" | "tarayici", "url": string (yalnızca tarayici için https adresi)}',
    sensitive: true,
    validate: (a) => {
      if (a.target === 'ayarlar' || a.target === 'harita') return null;
      if (a.target === 'tarayici') {
        return typeof a.url === 'string' && /^https:\/\/[^\s]+$/i.test(a.url) && a.url.length < 500
          ? null
          : 'Tarayıcı için geçerli bir https adresi gerekli.';
      }
      return 'Desteklenmeyen hedef.';
    },
    run: async (a) => {
      if (a.target === 'ayarlar') {
        await Linking.openSettings();
        return { ok: true, message: 'Ayarlar açıldı.' };
      }
      if (a.target === 'harita') {
        await Linking.openURL(Platform.OS === 'ios' ? 'http://maps.apple.com/' : 'geo:0,0');
        return { ok: true, message: 'Harita açıldı.' };
      }
      await Linking.openURL(a.url as string);
      return { ok: true, message: 'Tarayıcı açıldı.' };
    },
  },
  remember: {
    description: 'Kullanıcının istediği bir bilgiyi veya tercihi hafızaya kaydeder. args: {"kind": "preference"|"fact", "content": string}',
    sensitive: false,
    validate: (a) => ((a.kind === 'preference' || a.kind === 'fact') && isStr(a.content, 300) ? null : 'kind ve content gerekli.'),
    run: async (a) => {
      await addMemory(a.kind as 'preference' | 'fact', a.content as string);
      return { ok: true, message: 'Hafızaya kaydettim.' };
    },
  },
  get_storage_info: {
    description: 'Depolama bilgisini gösterir. args: {}',
    sensitive: false,
    validate: () => null,
    run: async () => {
      const [f, t] = await Promise.all([freeDisk(), totalDisk()]);
      return { ok: true, message: `Depolama: ${gb(f)} boş / ${gb(t)} toplam.` };
    },
  },
  get_system_info: {
    description: 'Pil ve sistem bilgisini gösterir. args: {}',
    sensitive: false,
    validate: () => null,
    run: async () => {
      const batt = await getBatteryText();
      const ram = Device.totalMemory ? `RAM ${gb(Device.totalMemory)}.` : '';
      return { ok: true, message: `${batt} ${Device.modelName ?? ''} ${Device.osName ?? ''} ${Device.osVersion ?? ''}. ${ram}`.trim() };
    },
  },
};

/** Modele gösterilen araç listesi. */
export function toolPrompt(): string {
  return Object.entries(TOOLS)
    .map(([name, t]) => `- ${name}: ${t.description}`)
    .join('\n');
}

export interface ParsedCall {
  name: string;
  args: Args;
}

/** Model çıktısından <tool>{...}</tool> bloğunu ayıklar. Bulamazsa null. */
export function parseToolCall(text: string): { call: ParsedCall | null; cleaned: string; error?: string } {
  const m = text.match(/<tool>([\s\S]*?)<\/tool>/);
  if (!m) return { call: null, cleaned: text };
  const cleaned = text.replace(m[0], '').trim();
  try {
    const obj = JSON.parse(m[1].trim());
    if (!obj || typeof obj.name !== 'string' || typeof obj.args !== 'object' || obj.args === null || Array.isArray(obj.args)) {
      return { call: null, cleaned, error: 'Araç isteği biçimi geçersiz.' };
    }
    return { call: { name: obj.name, args: obj.args as Args }, cleaned };
  } catch {
    return { call: null, cleaned, error: 'Araç isteği okunamadı.' };
  }
}

/** Doğrula → (gerekirse) onay al → çalıştır. */
export async function executeTool(call: ParsedCall): Promise<ToolResult> {
  const def = Object.prototype.hasOwnProperty.call(TOOLS, call.name) ? TOOLS[call.name] : undefined;
  if (!def) return { ok: false, message: `Bilinmeyen işlem reddedildi: "${call.name}".` };
  const err = def.validate(call.args);
  if (err) return { ok: false, message: `İşlem reddedildi: ${err}` };
  if (def.sensitive) {
    const yes = await confirmAction('Onay gerekiyor', `JARVIS şunu yapmak istiyor:\n\n${describe(call)}\n\nİzin veriyor musun?`);
    if (!yes) return { ok: false, message: 'İşlem iptal edildi.' };
  }
  try {
    return await def.run(call.args);
  } catch (e: any) {
    return { ok: false, message: 'İşlem başarısız oldu: ' + String(e?.message ?? e).slice(0, 140) };
  }
}

function describe(c: ParsedCall): string {
  const a = c.args;
  switch (c.name) {
    case 'set_alarm':
      return `Alarm kur: ${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}`;
    case 'create_calendar_event':
      return `Takvime ekle: "${a.title}" (${a.at})`;
    case 'open_app':
      return `Aç: ${a.target}${a.url ? ' → ' + a.url : ''}`;
    default:
      return `${c.name} ${JSON.stringify(a)}`;
  }
}

/**
 * Küçük modeller araç JSON'unu her zaman doğru üretemez. Çok net Türkçe
 * komutlar için model beklemeden aynı doğrulanmış araç katmanına yönlendirilir.
 */
export function quickIntent(text: string): ParsedCall | null {
  const t = text.trim();
  let m: RegExpMatchArray | null;

  if ((m = t.match(/^not\s*(?:al|et|ekle)\s*[:\-]?\s*(.+)$/i))) {
    const body = m[1].trim();
    return { name: 'create_note', args: { title: body.slice(0, 40), body } };
  }
  if ((m = t.match(/^görev\s*(?:ekle|oluştur)\s*[:\-]?\s*(.+)$/i))) {
    return { name: 'create_task', args: { title: m[1].trim() } };
  }
  if ((m = t.match(/^(\d{1,4})\s*(dakika|dk|saat|sn|saniye)\s*(?:sonra)?\s*(.+?)\s*(?:diye\s*)?hatırlat$/i))) {
    const n = Number(m[1]);
    const unit = m[2].toLowerCase();
    const minutes = unit.startsWith('saat') ? n * 60 : unit.startsWith('s') ? Math.max(1, Math.round(n / 60)) : n;
    return { name: 'create_reminder', args: { title: m[3].trim(), minutes } };
  }
  if ((m = t.match(/^(\d{1,5})\s*(dakika|dk|saniye|sn)\s*(?:lik)?\s*(?:zamanlayıcı|sayaç)/i))) {
    const n = Number(m[1]);
    return { name: 'set_timer', args: { seconds: m[2].toLowerCase().startsWith('d') ? n * 60 : n, label: 'Zamanlayıcı' } };
  }
  if (/^(?:pil|şarj)\b/i.test(t) || /pil(?:im)?\s*(?:kaç|durum)/i.test(t)) return { name: 'get_system_info', args: {} };
  if (/depolama|boş\s*alan/i.test(t) && t.length < 40) return { name: 'get_storage_info', args: {} };
  if (/^notlarımı\s*(?:göster|listele)/i.test(t)) return { name: 'list_notes', args: {} };
  if (/^görevlerimi\s*(?:göster|listele)/i.test(t)) return { name: 'list_tasks', args: {} };
  return null;
}
