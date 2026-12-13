import { DbState, Expense, GymClass, Member, Payment, Subscription, Trainer } from './models';
import { addDays, todayISO, uid } from './util';

function iso(daysAgo: number): string {
  return addDays(todayISO(), -daysAgo);
}

const NAMES_M = ['محمد عبد الرحمن', 'أحمد سيد', 'كريم مصطفى', 'يوسف الشريف', 'عمر خالد', 'مصطفى فتحي', 'زياد حسام', 'حسام الدين علي', 'طارق منير', 'أمير وليد', 'شادي إبراهيم', 'بلال حسن'];
const NAMES_F = ['سارة أحمد', 'ملك محمود', 'نور هشام', 'ريم عادل', 'هبة سامي', 'دينا فارس', 'ياسمين طارق', 'مريم صابر'];

export function buildSeed(): DbState {
  const plans = [
    { id: 'p-month', name: 'شهري', days: 30, price: 700 },
    { id: 'p-3m', name: '٣ شهور', days: 90, price: 1800, popular: true },
    { id: 'p-6m', name: '٦ شهور', days: 180, price: 3200 },
    { id: 'p-year', name: 'سنوي', days: 365, price: 5500 },
    { id: 'p-pt10', name: '١٠ حصص شخصية', days: 60, price: 2000, sessions: 10 },
  ];

  const members: Member[] = [];
  const subs: Subscription[] = [];
  const payments: Payment[] = [];
  const checkins: DbState['checkins'] = [];
  const expenses: Expense[] = [];
  // مصروفات تشغيل حقيقية لكل شهر من آخر ٣ شهور
  const now = new Date();
  for (let back = 2; back >= 0; back--) {
    const base = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const mk = (day: number) => `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const rows: [Expense['category'], number, number, string][] = [
      ['rent', 5000, 1, 'إيجار الصالة'],
      ['salaries', 4200, 1, 'رواتب المدربين والاستقبال'],
      ['electricity', 850, 5, 'فاتورة الكهرباء والمياه'],
      ['maintenance', 400, 12, 'صيانة أجهزة'],
      ['marketing', 350, 15, 'إعلانات سوشيال ميديا'],
    ];
    for (const [category, amount, day, note] of rows) {
      expenses.push({ id: uid('exp'), category, amount, date: mk(day), method: 'cash', note });
    }
  }

  let n = 1;
  const mk = (name: string, gender: 'male' | 'female', joinDaysAgo: number) => {
    const m: Member = {
      id: uid('m'),
      code: 'G-' + String(n).padStart(4, '0'),
      name,
      phone: '010' + String(10000000 + Math.floor(Math.random() * 89999999)).slice(0, 8),
      gender,
      joinDate: iso(joinDaysAgo),
      active: true,
    };
    n++;
    members.push(m);
    return m;
  };

  const statuses = ['active', 'active', 'expiring', 'active', 'expired', 'active', 'expiring', 'frozen', 'active', 'active', 'expired', 'active', 'active', 'expiring', 'active', 'active', 'active', 'active', 'expiring', 'active'];
  const allNames = [...NAMES_M, ...NAMES_F];
  allNames.forEach((name, i) => {
    const gender: 'male' | 'female' = NAMES_F.includes(name) ? 'female' : 'male';
    const m = mk(name, gender, 40 + i * 11);
    const st = statuses[i % statuses.length];
    const plan = plans[i % 4];
    let start = iso(plan.days - 12);
    const end = addDays(start, plan.days);
    if (st === 'expiring') { start = iso(plan.days - 3); }
    if (st === 'expired') { start = iso(plan.days + 20); }
    if (st === 'frozen') { start = iso(20); }
    const s: Subscription = {
      id: uid('s'),
      memberId: m.id,
      planId: plan.id,
      planName: plan.name,
      startDate: start,
      endDate: addDays(start, plan.days),
      price: plan.price,
      discount: 0,
      paid: plan.price,
      sessionsUsed: 0,
      frozenUntil: st === 'frozen' ? addDays(todayISO(), 10) : undefined,
      createdAt: start,
    };
    subs.push(s);
    payments.push({ id: uid('pay'), memberId: m.id, subscriptionId: s.id, amount: plan.price, method: i % 5 === 0 ? 'card' : i % 7 === 0 ? 'wallet' : 'cash', date: start });
    if (i % 6 === 0) {
      const prevStart = addDays(start, -plan.days);
      const prev: Subscription = { ...s, id: uid('s'), startDate: prevStart, endDate: addDays(prevStart, plan.days), frozenUntil: undefined, createdAt: prevStart };
      subs.push(prev);
      payments.push({ id: uid('pay'), memberId: m.id, subscriptionId: prev.id, amount: plan.price, method: 'cash', date: prevStart });
    }
  });

  const ptPlan = plans[4];
  members.slice(0, 4).forEach((m, i) => {
    const start = iso(10 + i * 3);
    const s: Subscription = {
      id: uid('s'), memberId: m.id, planId: ptPlan.id, planName: ptPlan.name,
      startDate: start, endDate: addDays(start, ptPlan.days), price: ptPlan.price, discount: 0,
      paid: ptPlan.price, sessionsTotal: 10, sessionsUsed: 2 + i, createdAt: start,
    };
    subs.push(s);
    payments.push({ id: uid('pay'), memberId: m.id, subscriptionId: s.id, amount: ptPlan.price, method: 'cash', date: start });
  });

  const activeMembers = members.filter((m) => subs.some((s) => s.memberId === m.id && s.endDate >= iso(0)));
  for (let d = 0; d < 21; d++) {
    const count = 5 + ((d * 7) % 9);
    for (let k = 0; k < count; k++) {
      const m = activeMembers[(d * 5 + k * 3) % activeMembers.length];
      const hour = 9 + ((k * 3) % 12);
      const day = iso(d);
      const at = `${day}T${String(hour).padStart(2, '0')}:${String((k * 11) % 60).padStart(2, '0')}:00+02:00`;
      checkins.push({ id: 'c_' + m.id + '_' + day, memberId: m.id, date: day, at });
    }
  }

  const trainers: Trainer[] = [
    { id: uid('t'), name: 'كابتن محمود سليم', phone: '01001234567', specialty: 'حديد وكمال أجسام', salary: 9000 },
    { id: uid('t'), name: 'كابتن سارة منصور', phone: '01123456789', specialty: 'زومبا ولياقة', salary: 7500 },
    { id: uid('t'), name: 'كابتن كريم عادل', phone: '01234567891', specialty: 'كروس فيت وملاكمة', salary: 8500 },
  ];

  const classes: GymClass[] = [
    { id: uid('cl'), name: 'حديد - مجموعة', trainerId: trainers[0].id, day: 0, time: '18:00', duration: 60, capacity: 15, memberIds: [] },
    { id: uid('cl'), name: 'كروس فيت', trainerId: trainers[2].id, day: 1, time: '19:00', duration: 45, capacity: 12, memberIds: [] },
    { id: uid('cl'), name: 'زومبا', trainerId: trainers[1].id, day: 2, time: '17:30', duration: 50, capacity: 20, memberIds: [] },
    { id: uid('cl'), name: 'ملاكمة', trainerId: trainers[2].id, day: 3, time: '20:00', duration: 60, capacity: 10, memberIds: [] },
    { id: uid('cl'), name: 'حديد - مجموعة', trainerId: trainers[0].id, day: 4, time: '18:00', duration: 60, capacity: 15, memberIds: [] },
    { id: uid('cl'), name: 'لياقة وتمدد', trainerId: trainers[1].id, day: 5, time: '10:00', duration: 45, capacity: 18, memberIds: [] },
  ];

  return {
    version: 1,
    members,
    plans,
    subscriptions: subs,
    payments,
    checkins,
    expenses,
    reminders: [],
    ptSessions: [],
    products: [],
    sales: [],
    trainers,
    classes,
    users: [
      { id: 'u-admin', username: 'admin', name: 'مدير الجيم', role: 'admin', pass: '1234' },
      { id: 'u-recep', username: 'reception', name: 'استقبال', role: 'reception', pass: '1234' },
      { id: 'u-demo', username: 'demo', name: 'عرض تجريبي', role: 'viewer', pass: '1234' },
    ],
    settings: {
      gymName: 'جيم أبطال الجيزة',
      phone: '01001234567',
      address: 'شارع الهرم، الجيزة',
      expiryAlertDays: 7,
      ownerPhone: '201000412617',
      openTime: '08:00',
      closeTime: '23:00',
    },
    seq: n,
  };
}
