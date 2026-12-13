import { Subscription } from './models';

export function uid(prefix = 'id'): string {
  return prefix + '-' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

export function todayISO(): string {
  return ymd(new Date());
}

export function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** وقت الحضور بتوقيت الجهاز مع فرق التوقيت — أول ١٠ حروف فيه = يوم الحضور */
export function nowLocalISO(): string {
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${ymd(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.000${sign}${p(Math.floor(abs / 60))}:${p(abs % 60)}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function diffDays(fromISO: string, toISO: string): number {
  const a = parseISO(fromISO.slice(0, 10)).getTime();
  const b = parseISO(toISO.slice(0, 10)).getTime();
  return Math.round((b - a) / 86400000);
}

export function daysLeft(endISO: string): number {
  return diffDays(todayISO(), endISO);
}

export function fmtMoney(n: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Math.round(n * 100) / 100);
}

export function fmtDate(iso?: string): string {
  if (!iso) return '—';
  const d = parseISO(iso.slice(0, 10));
  return d.toLocaleDateString('ar-EG-u-nu-latn', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export type SubState = 'active' | 'expiring' | 'frozen' | 'expired' | 'finished' | 'upcoming';

export function subState(s: Subscription, alertDays = 7): SubState {
  const left = daysLeft(s.endDate);
  // اشتراك لسه ما بدأش (متجدد مقدمًا) — مش نشط من دلوقتي
  if (daysLeft(s.startDate) > 0) return 'upcoming';
  if (s.frozenUntil && daysLeft(s.frozenUntil) >= 0) return 'frozen';
  if (left < 0) return 'expired';
  if (s.sessionsTotal && s.sessionsUsed >= s.sessionsTotal) return 'finished';
  if (left <= alertDays) return 'expiring';
  return 'active';
}

/** أقصى عدد مرات تجميد للاشتراك الواحد */
export const MAX_FREEZES = 2;

export const EXPENSE_LABEL: Record<string, string> = {
  rent: 'إيجار',
  salaries: 'رواتب',
  electricity: 'كهرباء ومياه',
  maintenance: 'صيانة',
  marketing: 'تسويق',
  other: 'مصروفات أخرى',
};

export const EXPENSE_CATS: { key: string; label: string; icon: string }[] = [
  { key: 'rent', label: 'إيجار', icon: 'home' },
  { key: 'salaries', label: 'رواتب', icon: 'users' },
  { key: 'electricity', label: 'كهرباء ومياه', icon: 'bolt' },
  { key: 'maintenance', label: 'صيانة', icon: 'wrench' },
  { key: 'marketing', label: 'تسويق', icon: 'chart' },
  { key: 'other', label: 'أخرى', icon: 'card' },
];

export const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function monthLabelAr(mk: string): string {
  const [y, m] = mk.split('-').map(Number);
  return (MONTHS_AR[m - 1] ?? mk) + ' ' + y;
}

export const DEFAULT_TEMPLATES: Record<string, string> = {
  msgWelcome: 'أهلاً {{name}} في {{gym}} 💪\nكودك {{code}} — اشتراكك بدأ النهاردة. أي استفسار كلمنا على {{phone}}.',
  msg7: 'أهلاً {{name}}، اشتراكك في {{gym}} هينتهي خلال {{days}} يوم ({{end}}).\nتحب نجددهولك؟',
  msg3: 'أهلاً {{name}}، باقي {{days}} يوم ويخلص اشتراكك في {{gym}} ({{end}}).\nمتحرمش نفسك من التمرين 💪',
  msg0: 'اشتراكك في {{gym}} بينتهي النهاردة ({{end}}).\nتعالى جدده ومتقطعش تمرينك 💪',
  msgRenewal: 'أهلاً {{name}}، اشتراكك في {{gym}} انتهى من {{days}} يوم ({{end}}).\nنرجّعهولك؟ كلمنا على {{phone}}.',
  msgDebt: 'أهلاً {{name}}، فاضل على اشتراكك في {{gym}} مبلغ {{amount}} ج.م من {{end}}.\nتحب نسدد مع بعض؟ كلمنا على {{phone}}.',
  msgCard: 'أهلاً {{name}} 💪\nده كارتك الرقمي في {{gym}}:\n{{link}}\nافتح اللينك أو خلي حد يمسحه من الاستقبال وتسجيل حضورك يبقى تلقائي.\nكودك: {{code}}',
  msgDaily: 'تقرير {{gym}} — {{date}}\nالحضور النهاردة: {{attendance}}\nإيراد النهاردة: {{revenue}} ج.م\nمصروف النهاردة: {{expenses}} ج.م\nاشتراكات هتنتهي خلال ٧ أيام: {{expiring}}\nأعضاء ما جوش من ١٤ يوم: {{silent}}\nديون جديدة: {{debts}} ج.م',
};

/** يحوّل رقم مصري محلي لصيغة واتساب الدولية */
export function waPhone(phone: string): string {
  const d = (phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('20')) return d;
  if (d.startsWith('0')) return '20' + d.slice(1);
  if (d.length === 10) return '20' + d;
  return d;
}

export function waLink(phone: string, text: string): string {
  return 'https://wa.me/' + waPhone(phone) + '?text=' + encodeURIComponent(text);
}

export function fillTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_m, k) => vars[k] ?? '');
}

export const GOALS = ['تخسيس', 'تضخيم', 'لياقة عامة', 'قوة', 'تأهيل بعد إصابة'];

export const REMINDER_LABEL: Record<string, string> = {
  welcome: 'ترحيب',
  d7: 'قبل ٧ أيام',
  d3: 'قبل ٣ أيام',
  d0: 'يوم الانتهاء',
  renewal: 'تجديد',
};

export const SUB_LABEL: Record<SubState, string> = {
  active: 'نشط',
  expiring: 'قرب ينتهي',
  frozen: 'موقوف',
  expired: 'منتهي',
  finished: 'خلصت الحصص',
  upcoming: 'لم يبدأ',
};

export const DAY_NAMES = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

export function weekdayIndex(d: Date): number {
  return (d.getDay() + 1) % 7;
}
