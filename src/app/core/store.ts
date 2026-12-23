import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, runTransaction, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import { auth, C, db as fs, P, setGymScope } from './firebase';
import { buildSeed } from './seed';
import { DEMO_GYM_ID, isDemoSession, readDemoSnapshot, writeDemoSnapshot } from './demo';
import {
  Checkin, DbState, Expense, Gym, GymClass, Measurement, Member, Payment, Plan, Product, Program, PtSession, Reminder, ReminderType, Role, Settings, ShopSale, Subscription, Trainer, User,
} from './models';
import { Toast } from './toast';
import { nowLocalISO } from './util';
import { Auth } from './auth';
import { addDays, daysLeft, DEFAULT_TEMPLATES, fmtDate, fmtMoney, MAX_FREEZES, subState, SubState, todayISO, uid } from './util';

export interface NewSubInput {
  memberId: string;
  planId: string;
  startDate: string;
  price: number;
  discount: number;
  paid: number;
  method: Payment['method'];
  note?: string;
}

const DEFAULT_SETTINGS: Settings = {
  gymName: '',
  phone: '',
  address: '',
  expiryAlertDays: 7,
  openTime: '08:00',
  closeTime: '23:00',
};

@Injectable({ providedIn: 'root' })
export class Db {
  private toast = inject(Toast);

  readonly members = signal<Member[]>([]);
  readonly plans = signal<Plan[]>([]);
  readonly subscriptions = signal<Subscription[]>([]);
  readonly payments = signal<Payment[]>([]);
  readonly checkins = signal<Checkin[]>([]);
  readonly expenses = signal<Expense[]>([]);
  readonly reminders = signal<Reminder[]>([]);
  readonly ptSessions = signal<PtSession[]>([]);
  readonly products = signal<Product[]>([]);
  readonly sales = signal<ShopSale[]>([]);
  readonly trainers = signal<Trainer[]>([]);
  readonly classes = signal<GymClass[]>([]);
  readonly users = signal<User[]>([]);
  readonly gyms = signal<Gym[]>([]);
  readonly currentGymId = signal<string>('');
  /** حساب مستخدم مش مربوط بأي جيم (اتشال من الجيم) */
  readonly noGym = signal(false);
  readonly settings = signal<Settings>(DEFAULT_SETTINGS);
  readonly ready = signal(false);

  /**
   * وضع الديمو: كل البيانات في الذاكرة + sessionStorage، ومفيش أي قراءة أو كتابة
   * على Firestore. الجلسة والصلاحيات جاية من `core/auth.ts`.
   */
  readonly demo = isDemoSession();
  private demoState: DbState | null = null;
  private demoUsers: User[] = [
    { id: 'u-demo', username: 'demo', name: 'مدير الجيم (ديمو)', role: 'admin', gymId: DEMO_GYM_ID, pass: '' },
    { id: 'u-demo-2', username: 'reception', name: 'استقبال (ديمو)', role: 'reception', gymId: DEMO_GYM_ID, pass: '' },
  ];

  private loaded = new Set<string>();
  private expected: string[] = [];
  readonly alertDays = computed(() => this.settings().expiryAlertDays || 7);

  private auth = inject(Auth);
  private started = false;
  private dataStarted = false;
  private subs: Array<() => void> = [];
  private rootSubs: Array<() => void> = [];

  constructor() {
    // مفيش أي قراءة من Firestore قبل تسجيل الدخول
    effect(() => {
      if (this.auth.user()) void this.start();
      else this.stop();
    });
  }

  /**
   * العزل: كل مستخدم بيفتح مستمعين جيم واحد بس — الجيم اللي هو عضو فيه.
   * صاحب النظام (owner) هو الوحيد اللي بيشوف قايمة الجيمات وكل المستخدمين.
   */
  private async start() {
    if (this.started) return;
    const me = this.auth.user();
    if (!me) return;
    this.started = true;
    this.loaded.clear();
    this.noGym.set(false);
    if (this.demo) { this.startDemo(); return; }
    try { await auth.currentUser?.getIdToken(); } catch { /* التوكن بيتجدد لوحده */ }
    if (!this.started) return;

    if (me.owner) {
      this.watchRoot<Gym>(C.gyms, (rows) => {
        const list = rows.slice().sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
        this.gyms.set(list);
        if (!list.length) { this.ready.set(true); return; }
        const saved = localStorage.getItem('eh_gym_scope');
        const pick = list.find((g) => g.id === saved) ?? list.find((g) => g.members && g.members[me.id]) ?? list[0];
        if (pick && pick.id !== this.currentGymId()) this.applyGym(pick.id);
        this.startData();
      });
      this.watchRoot<User>(C.users, (rows) => this.users.set(rows.slice().sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))));
      return;
    }

    // مستخدم جيم: بيقرا جيمه هو بس — مفيش قايمة جيمات ومفيش مستخدمين من جيم تاني
    if (!me.gymId) { this.noGym.set(true); this.ready.set(true); return; }
    this.applyGym(me.gymId);
    this.watchGymDoc(me.gymId, me.role === 'admin');
    this.startData();
  }

  // ---------- وضع الديمو ----------
  private get demoSt(): DbState {
    if (!this.demoState) this.demoState = readDemoSnapshot()?.state ?? buildSeed();
    return this.demoState;
  }

  private demoSave(): void {
    writeDemoSnapshot({ state: this.demoSt });
  }

  /** اسم المجموعة من غير بادئة الجيم */
  private demoKey(coll: string): string {
    return coll.replace(/^gyms\/[^/]+\//, '');
  }

  /** المجموعة → الحقل في الحالة + الـsignal بتاعها */
  private demoTarget(coll: string): { key: keyof DbState; rows: () => unknown[]; set: (rows: unknown[]) => void } | null {
    switch (this.demoKey(coll)) {
      case C.members: return { key: 'members', rows: () => this.members(), set: (r) => this.members.set(r as Member[]) };
      case C.plans: return { key: 'plans', rows: () => this.plans(), set: (r) => this.plans.set(r as Plan[]) };
      case C.subscriptions: return { key: 'subscriptions', rows: () => this.subscriptions(), set: (r) => this.subscriptions.set(r as Subscription[]) };
      case C.payments: return { key: 'payments', rows: () => this.payments(), set: (r) => this.payments.set(r as Payment[]) };
      case C.checkins: return { key: 'checkins', rows: () => this.checkins(), set: (r) => this.checkins.set(r as Checkin[]) };
      case C.expenses: return { key: 'expenses', rows: () => this.expenses(), set: (r) => this.expenses.set(r as Expense[]) };
      case C.reminders: return { key: 'reminders', rows: () => this.reminders(), set: (r) => this.reminders.set(r as Reminder[]) };
      case C.ptSessions: return { key: 'ptSessions', rows: () => this.ptSessions(), set: (r) => this.ptSessions.set(r as PtSession[]) };
      case C.products: return { key: 'products', rows: () => this.products(), set: (r) => this.products.set(r as Product[]) };
      case C.sales: return { key: 'sales', rows: () => this.sales(), set: (r) => this.sales.set(r as ShopSale[]) };
      case C.trainers: return { key: 'trainers', rows: () => this.trainers(), set: (r) => this.trainers.set(r as Trainer[]) };
      case C.classes: return { key: 'classes', rows: () => this.classes(), set: (r) => this.classes.set(r as GymClass[]) };
      default: return null;
    }
  }

  /** كتابة في وضع الديمو: data = null معناها حذف */
  private demoWrite(coll: string, id: string, data: object | null): void {
    if (this.demoKey(coll) === C.settings) {
      this.demoSt.settings = { ...this.demoSt.settings, ...(data as object) } as Settings;
      this.settings.set(this.demoSt.settings);
      this.demoSave();
      return;
    }
    const target = this.demoTarget(coll);
    if (!target) return;
    const rows = [...(target.rows() as Array<Record<string, unknown>>)];
    const at = rows.findIndex((r) => r['id'] === id);
    if (data === null) {
      if (at >= 0) rows.splice(at, 1);
    } else if (at >= 0) {
      rows[at] = { ...rows[at], ...(data as object) };
    } else {
      rows.push({ id, ...(data as object) });
    }
    target.set(rows);
    (this.demoSt as unknown as Record<string, unknown>)[target.key as string] = rows;
    this.demoSave();
  }

  /** فتح الجيم الوهمي وبياناته الجاهزة — من غير أي اتصال بالسيرفر */
  private startDemo(): void {
    const st = this.demoSt;
    this.currentGymId.set(DEMO_GYM_ID);
    setGymScope(DEMO_GYM_ID);
    this.gyms.set([{ id: DEMO_GYM_ID, name: st.settings.gymName || 'جيم الديمو', createdAt: todayISO(), members: { 'u-demo': 'admin' } }]);
    this.members.set(st.members ?? []);
    this.plans.set(st.plans ?? []);
    this.subscriptions.set(st.subscriptions ?? []);
    this.payments.set(st.payments ?? []);
    this.checkins.set(st.checkins ?? []);
    this.expenses.set(st.expenses ?? []);
    this.reminders.set(st.reminders ?? []);
    this.ptSessions.set(st.ptSessions ?? []);
    this.products.set(st.products ?? []);
    this.sales.set(st.sales ?? []);
    this.trainers.set(st.trainers ?? []);
    this.classes.set(st.classes ?? []);
    this.settings.set(st.settings);
    this.users.set(this.demoUsers);
    this.noGym.set(false);
    this.ready.set(true);
  }

  private applyGym(id: string) {
    localStorage.setItem('eh_gym_scope', id);
    this.currentGymId.set(id);
    setGymScope(id);
  }

  /** مستمع بيانات التشغيل للجيم الحالي */
  private startData() {
    if (this.dataStarted || !this.currentGymId()) return;
    this.dataStarted = true;
    this.loaded.clear();
    this.expected = ['members', 'plans', 'subscriptions', 'payments', 'checkins', 'expenses', 'reminders', 'ptSessions', 'products', 'sales', 'trainers', 'classes', 'settings'];
    this.watch<Member>(P.members, (rows) => this.members.set(rows.sort((a, b) => (a.code ?? '').localeCompare(b.code ?? ''))));
    this.watch<Plan>(P.plans, (rows) => this.plans.set(rows));
    this.watch<Subscription>(P.subscriptions, (rows) => this.subscriptions.set(rows));
    this.watch<Payment>(P.payments, (rows) => this.payments.set(rows));
    this.watch<Checkin>(P.checkins, (rows) => this.checkins.set(rows));
    this.watch<Expense>(P.expenses, (rows) => this.expenses.set(rows));
    this.watch<Reminder>(P.reminders, (rows) => this.reminders.set(rows));
    this.watch<PtSession>(P.ptSessions, (rows) => this.ptSessions.set(rows));
    this.watch<Product>(P.products, (rows) => this.products.set(rows));
    this.watch<ShopSale>(P.sales, (rows) => this.sales.set(rows));
    this.watch<Trainer>(P.trainers, (rows) => this.trainers.set(rows));
    this.watch<GymClass>(P.classes, (rows) => this.classes.set(rows));
    this.watchDoc<Settings>(P.settings, 'main', (data) => this.settings.set(data ?? DEFAULT_SETTINGS), 'settings');
  }

  readonly currentGym = computed(() => this.gyms().find((g) => g.id === this.currentGymId()));

  /** التبديل بين الجيمات — لصاحب النظام بس */
  switchGym(id: string) {
    if (!id || id === this.currentGymId()) return;
    this.stopData();
    this.applyGym(id);
    this.startData();
    this.toast.show('اتنقلت لجيم تاني');
  }

  /** إنشاء جيم جديد — صاحب النظام بس، وبيتكتب نفسه مدير جواه */
  async createGym(name: string): Promise<boolean> {
    if (this.demo) { this.toast.show('الديمو مش بيعمل جيمات جديدة — جرّب من حسابك الحقيقي'); return false; }
    try {
      const me = auth.currentUser?.uid;
      if (!me) return false;
      const id = uid();
      await setDoc(doc(fs, C.gyms, id), {
        name: name.trim(), createdAt: todayISO(), ownerUid: me, members: { [me]: 'admin' },
      });
      // إعدادات الجيم الجديد بتبدأ باسمه — مش باسم جيم تاني
      await setDoc(doc(fs, 'gyms/' + id + '/gymSettings', 'main'), { ...DEFAULT_SETTINGS, gymName: name.trim() });
      this.switchGym(id);
      return true;
    } catch (e) { this.fail(e); return false; }
  }

  /** مستخدمين الجيم الحالي (لمدير الجيم): بيقراهم من خريطة الأعضاء */
  private async loadGymUsers(g: Gym) {
    if (this.demo) return;
    const rows: User[] = [];
    for (const u of Object.keys(g.members ?? {})) {
      try {
        const snap = await getDoc(doc(fs, C.users, u));
        if (snap.exists()) {
          const d = snap.data() as Omit<User, 'id' | 'pass'>;
          rows.push({ ...d, id: snap.id, pass: '' });
        } else {
          rows.push({ id: u, name: 'مستخدم', username: '', role: (g.members?.[u] as Role) ?? 'viewer', gymId: g.id, pass: '' });
        }
      } catch { /* بروفايل مش مقروء — مش مشكلة */ }
    }
    this.users.set(rows.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')));
  }

  /** إضافة/تعديل مستخدم جوه جيم: الخريطة في مستند الجيم + الجيم والدور في بروفايله */
  async saveGymUser(userId: string, data: { name: string; username?: string; role: Role; gymId: string }): Promise<boolean> {
    if (this.demo) {
      this.demoUsers = this.demoUsers.map((u) => u.id === userId
        ? { ...u, name: data.name, role: data.role, ...(data.username ? { username: data.username } : {}) }
        : u);
      this.users.set(this.demoUsers);
      return true;
    }
    try {
      const g = this.gyms().find((x) => x.id === data.gymId);
      const members = { ...(g?.members ?? {}), [userId]: data.role };
      await setDoc(doc(fs, C.gyms, data.gymId), { members }, { merge: true });
      await setDoc(doc(fs, C.users, userId), {
        name: data.name, role: data.role, gymId: data.gymId,
        ...(data.username ? { username: data.username } : {}),
      }, { merge: true });
      if (this.auth.user()?.id === userId) await this.auth.reload();
      if (!this.auth.isOwner() && this.currentGymId() === data.gymId) await this.loadGymUsers({ ...(g as Gym), members });
      return true;
    } catch (e) { this.fail(e); return false; }
  }

  /** شيل مستخدم من الجيم (واحد مشي): بيتشال من الخريطة وبروفايله يتفصل عن الجيم */
  async removeGymUser(userId: string, gymId: string): Promise<boolean> {
    if (this.demo) {
      this.demoUsers = this.demoUsers.filter((u) => u.id !== userId);
      this.users.set(this.demoUsers);
      return true;
    }
    try {
      const g = this.gyms().find((x) => x.id === gymId);
      const members = { ...(g?.members ?? {}) };
      delete members[userId];
      await setDoc(doc(fs, C.gyms, gymId), { members }, { merge: true });
      await setDoc(doc(fs, C.users, userId), { gymId: '', role: 'viewer' }, { merge: true });
      if (!this.auth.isOwner()) await this.loadGymUsers({ ...(g as Gym), members });
      return true;
    } catch (e) { this.fail(e); return false; }
  }

  /** إغلاق كل المستمعين (خروج) */
  private stop() {
    if (this.demo) { this.started = false; return; }
    this.stopData();
    for (const u of this.rootSubs) { try { u(); } catch { /* already closed */ } }
    this.rootSubs = [];
    this.started = false;
    this.noGym.set(false);
    this.users.set([]);
    this.gyms.set([]);
    this.currentGymId.set('');
  }

  /** إغلاق مستمعين بيانات الجيم بس (تبديل جيم) */
  private stopData() {
    for (const u of this.subs) { try { u(); } catch { /* already closed */ } }
    this.subs = [];
    this.dataStarted = false;
    this.loaded.clear();
    this.ready.set(false);
    this.members.set([]); this.plans.set([]); this.subscriptions.set([]); this.payments.set([]);
    this.checkins.set([]); this.expenses.set([]); this.reminders.set([]); this.ptSessions.set([]);
    this.products.set([]); this.sales.set([]); this.trainers.set([]); this.classes.set([]);
    this.settings.set(DEFAULT_SETTINGS);
  }

  /** Retry a listener a few times: the very first request after sign-in can race the auth token. */
  private retry(name: string, attempt: number, run: () => void) {
    if (!this.started) return;
    setTimeout(() => { if (this.started) run(); }, 600 * (attempt + 1));
  }

  private watch<T>(name: string, apply: (rows: T[]) => void, attempt = 0) {
    let un: () => void = () => {};
    let closed = false;
    un = onSnapshot(collection(fs, name), (snap) => {
      apply(snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as T[]);
      this.markLoaded(name);
    }, (err) => {
      if (closed) return;
      closed = true;
      try { un(); } catch { /* noop */ }
      this.subs = this.subs.filter((x) => x !== un);
      if ((err as { code?: string }).code === 'permission-denied' && attempt < 3) {
        this.retry(name, attempt, () => this.watch<T>(name, apply, attempt + 1));
        return;
      }
      this.toast.show('مشكلة في تحميل البيانات — سجّل الخروج وادخل تاني', 'err');
      this.markLoaded(name);
    });
    this.subs.push(un);
  }

  /** مستمع على مستوى الحساب (قايمة الجيمات/المستخدمين — لصاحب النظام بس) */
  private watchRoot<T>(coll: string, apply: (rows: T[]) => void) {
    const un = onSnapshot(collection(fs, coll), (snap) => {
      apply(snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as T[]);
    }, () => { /* مش مسموح: مفيش قايمة */ });
    this.rootSubs.push(un);
  }

  /** مستند الجيم بتاع المستخدم — ومنه خريطة الأعضاء لمستخدمين الجيم */
  private watchGymDoc(gymId: string, withUsers: boolean) {
    let attempt = 0;
    const open = () => {
      const un = onSnapshot(doc(fs, C.gyms, gymId), (snap) => {
        const g = snap.exists() ? ({ id: snap.id, ...(snap.data() as object) } as Gym) : undefined;
        this.gyms.set(g ? [g] : []);
        if (withUsers && g) void this.loadGymUsers(g);
      }, (err) => {
        try { un(); } catch { /* noop */ }
        if ((err as { code?: string }).code === 'permission-denied' && attempt < 2) {
          attempt++;
          setTimeout(open, 800 * attempt);
          return;
        }
        this.toast.show('مش قادر أحمّل بيانات الجيم — كلّم مدير الجيم', 'err');
      });
      this.rootSubs.push(un);
    };
    open();
  }

  private watchDoc<T>(coll: string, id: string, apply: (data: T | undefined) => void, key: string, attempt = 0) {
    let un: () => void = () => {};
    let closed = false;
    un = onSnapshot(doc(fs, coll, id), (snap) => {
      apply(snap.data() as T | undefined);
      this.markLoaded(key);
    }, (err) => {
      if (closed) return;
      closed = true;
      try { un(); } catch { /* noop */ }
      this.subs = this.subs.filter((x) => x !== un);
      if ((err as { code?: string }).code === 'permission-denied' && attempt < 3) {
        this.retry(key, attempt, () => this.watchDoc<T>(coll, id, apply, key, attempt + 1));
        return;
      }
      apply(undefined);
      this.markLoaded(key);
    });
    this.subs.push(un);
  }

  private markLoaded(name: string) {
    this.loaded.add(name);
    if (this.expected.length && this.loaded.size >= this.expected.length) this.ready.set(true);
  }

  // ---------- derived ----------
  readonly currentSubs = computed(() => {
    const map = new Map<string, Subscription>();
    const today = todayISO();
    for (const s of this.subscriptions()) {
      const cur = map.get(s.memberId);
      const sStarted = s.startDate <= today;
      const curStarted = cur ? cur.startDate <= today : false;
      if (!cur) { map.set(s.memberId, s); continue; }
      if (sStarted && !curStarted) { map.set(s.memberId, s); continue; }
      if (sStarted && curStarted) {
        // الاتنين بدأوا: الأطول نهاية هو الحالي
        if (s.endDate > cur.endDate) map.set(s.memberId, s);
        continue;
      }
      if (!sStarted && !curStarted && s.startDate < cur.startDate) map.set(s.memberId, s);
    }
    return map;
  });

  readonly activeMembers = computed(() => {
    const alert = this.alertDays();
    return this.members().filter((m) => {
      const s = this.currentSubs().get(m.id);
      if (!s) return false;
      const st = subState(s, alert);
      return st === 'active' || st === 'expiring';
    });
  });

  readonly expiring = computed(() => {
    const alert = this.alertDays();
    return this.members()
      .map((m) => ({ member: m, sub: this.currentSubs().get(m.id) }))
      .filter((x): x is { member: Member; sub: Subscription } => !!x.sub && subState(x.sub, alert) === 'expiring')
      .sort((a, b) => a.sub.endDate.localeCompare(b.sub.endDate));
  });

  readonly expired = computed(() => {
    const alert = this.alertDays();
    return this.members()
      .map((m) => ({ member: m, sub: this.currentSubs().get(m.id) }))
      .filter((x): x is { member: Member; sub: Subscription } => !!x.sub && ['expired', 'finished'].includes(subState(x.sub, alert)));
  });

  readonly todayCheckins = computed(() => {
    const t = todayISO();
    return this.checkins().filter((c) => (c.date ?? c.at.slice(0, 10)) === t).sort((a, b) => b.at.localeCompare(a.at));
  });

  readonly monthRevenue = computed(() => {
    const mk = todayISO().slice(0, 7);
    return this.payments().filter((p) => p.date.slice(0, 7) === mk).reduce((a, p) => a + p.amount, 0);
  });

  readonly todayRevenue = computed(() => {
    const t = todayISO();
    return this.payments().filter((p) => p.date === t).reduce((a, p) => a + p.amount, 0);
  });

  readonly monthExpenses = computed(() => {
    const mk = todayISO().slice(0, 7);
    return this.expenses().filter((e) => e.date.slice(0, 7) === mk).reduce((a, e) => a + e.amount, 0);
  });

  /** صافي الربح = الإيراد الفعلي المحصّل − المصروفات، مش إجمالي التعاقدات */
  readonly monthProfit = computed(() => this.monthRevenue() - this.monthExpenses());

  // ---------- lookups ----------
  member(id: string): Member | undefined { return this.members().find((m) => m.id === id); }
  memberName(id: string): string { return this.member(id)?.name ?? '—'; }
  plan(id: string): Plan | undefined { return this.plans().find((p) => p.id === id); }
  trainer(id: string): Trainer | undefined { return this.trainers().find((t) => t.id === id); }

  subsOf(memberId: string): Subscription[] {
    return this.subscriptions().filter((s) => s.memberId === memberId).sort((a, b) => b.endDate.localeCompare(a.endDate));
  }

  currentSub(memberId: string): Subscription | undefined { return this.currentSubs().get(memberId); }

  statusOf(memberId: string): { state: SubState | 'none'; sub?: Subscription; left: number } {
    const sub = this.currentSub(memberId);
    if (!sub) return { state: 'none', left: 0 };
    return { state: subState(sub, this.alertDays()), sub, left: daysLeft(sub.endDate) };
  }

  paymentsOf(memberId: string): Payment[] {
    return this.payments().filter((p) => p.memberId === memberId).sort((a, b) => b.date.localeCompare(a.date));
  }

  checkinsOf(memberId: string): Checkin[] {
    return this.checkins().filter((c) => c.memberId === memberId).sort((a, b) => b.at.localeCompare(a.at));
  }

  // ---------- write helpers ----------
  private fail(err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    this.toast.show(code === 'permission-denied' ? 'مش مسموح لك بالعملية دي' : 'حصل خطأ في الحفظ — جرّب تاني', 'err');
  }

  private clean<T extends object>(o: T): T {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
    return out as T;
  }

  private async put(coll: string, id: string, data: object) {
    if (this.demo) { this.demoWrite(coll, id, this.clean(data)); return; }
    try { await setDoc(doc(fs, coll, id), this.clean(data), { merge: true }); }
    catch (e) { this.fail(e); }
  }

  private async patch(coll: string, id: string, data: object) {
    if (this.demo) { this.demoWrite(coll, id, this.clean(data)); return; }
    try { await updateDoc(doc(fs, coll, id), this.clean(data)); }
    catch (e) { this.fail(e); }
  }

  private async remove(coll: string, id: string) {
    if (this.demo) { this.demoWrite(coll, id, null); return; }
    try { await deleteDoc(doc(fs, coll, id)); }
    catch (e) { this.fail(e); }
  }

  // ---------- members ----------
  addMember(input: {
    name: string; phone: string; gender: 'male' | 'female'; birthDate?: string; notes?: string;
    nationalId?: string; goal?: string; emergencyName?: string; emergencyPhone?: string; photo?: string;
  }): Member {
    const seq = this.members().length + 1;
    const used = new Set(this.members().map((m) => m.code));
    let code = 'G-' + String(seq).padStart(4, '0');
    let n = seq;
    while (used.has(code)) { n++; code = 'G-' + String(n).padStart(4, '0'); }
    const created: Member = {
      id: uid('m'), code, name: input.name.trim(), phone: input.phone.trim(),
      gender: input.gender, birthDate: input.birthDate, joinDate: todayISO(),
      notes: input.notes, active: true,
      nationalId: input.nationalId, goal: input.goal, emergencyName: input.emergencyName,
      emergencyPhone: input.emergencyPhone, photo: input.photo, referralCode: code,
    };
    const { id, ...rest } = created;
    void this.put(P.members, id, rest);
    return created;
  }

  updateMember(id: string, patch: Partial<Member>) {
    const { id: _omit, ...rest } = patch;
    void this.patch(P.members, id, rest);
  }

  /** كل بيانات العضو قبل الحذف — بترجع زي ما هي لو المستخدم ضغط تراجع */
  memberSnapshot(id: string) {
    return {
      member: this.members().find((m) => m.id === id),
      subs: this.subscriptions().filter((x) => x.memberId === id),
      payments: this.payments().filter((x) => x.memberId === id),
      checkins: this.checkins().filter((x) => x.memberId === id),
      classes: this.classes().filter((g) => g.memberIds.includes(id)).map((g) => ({ id: g.id, memberIds: g.memberIds })),
    };
  }

  /** رجوع الحذف: بيرجّع العضو وكل حاجة كانت متعلقة بيه */
  async restoreMember(snap: ReturnType<Db['memberSnapshot']>) {
    if (this.demo) {
      if (!snap.member) return;
      const { id, ...rest } = snap.member;
      this.demoWrite(P.members, id, rest);
      for (const s of snap.subs) { const { id: sid, ...sr } = s; this.demoWrite(P.subscriptions, sid, sr); }
      for (const p of snap.payments) { const { id: pid, ...pr } = p; this.demoWrite(P.payments, pid, pr); }
      for (const c of snap.checkins) { const day = c.date ?? c.at.slice(0, 10); this.demoWrite(P.checkins, 'c_' + c.memberId + '_' + day, { ...c, id: undefined, date: day }); }
      for (const g of snap.classes) this.demoWrite(P.classes, g.id, { memberIds: g.memberIds });
      return;
    }
    try {
      if (!snap.member) return;
      const batch = writeBatch(fs);
      const { id, ...rest } = snap.member;
      batch.set(doc(fs, P.members, id), rest);
      for (const s of snap.subs) { const { id: sid, ...sr } = s; batch.set(doc(fs, P.subscriptions, sid), sr); }
      for (const p of snap.payments) { const { id: pid, ...pr } = p; batch.set(doc(fs, P.payments, pid), pr); }
      for (const c of snap.checkins) {
        // معرّف الحضور لازم يفضل بشكل c_<العضو>_<اليوم> — القواعد بترفض غيره
        const day = c.date ?? c.at.slice(0, 10);
        const { id: _cid, ...cr } = c;
        batch.set(doc(fs, P.checkins, 'c_' + c.memberId + '_' + day), { ...cr, date: day });
      }
      for (const g of snap.classes) batch.update(doc(fs, P.classes, g.id), { memberIds: g.memberIds });
      await batch.commit();
    } catch (e) { this.fail(e); }
  }

  async deleteMember(id: string) {
    if (this.demo) {
      this.demoWrite(P.members, id, null);
      for (const s of this.subscriptions().filter((x) => x.memberId === id)) this.demoWrite(P.subscriptions, s.id, null);
      for (const p of this.payments().filter((x) => x.memberId === id)) this.demoWrite(P.payments, p.id, null);
      for (const c of this.checkins().filter((x) => x.memberId === id)) this.demoWrite(P.checkins, c.id, null);
      for (const g of this.classes().filter((x) => x.memberIds.includes(id))) {
        this.demoWrite(P.classes, g.id, { memberIds: g.memberIds.filter((m) => m !== id) });
      }
      return;
    }
    try {
      const batch = writeBatch(fs);
      batch.delete(doc(fs, P.members, id));
      for (const s of this.subscriptions().filter((x) => x.memberId === id)) batch.delete(doc(fs, P.subscriptions, s.id));
      for (const p of this.payments().filter((x) => x.memberId === id)) batch.delete(doc(fs, P.payments, p.id));
      for (const c of this.checkins().filter((x) => x.memberId === id)) batch.delete(doc(fs, P.checkins, c.id));
      for (const g of this.classes().filter((x) => x.memberIds.includes(id))) {
        batch.update(doc(fs, P.classes, g.id), { memberIds: g.memberIds.filter((m) => m !== id) });
      }
      await batch.commit();
    } catch (e) { this.fail(e); }
  }

  // ---------- plans ----------
  addPlan(p: Omit<Plan, 'id'>) { void this.put(P.plans, uid('p'), p); }

  updatePlan(id: string, p: Partial<Plan>) {
    const { id: _omit, ...rest } = p;
    void this.patch(P.plans, id, rest);
  }

  deletePlan(id: string) { void this.remove(P.plans, id); }

  // ---------- subscriptions ----------
  newSubscription(input: NewSubInput): Subscription {
    const plan = this.plan(input.planId);
    const created: Subscription = {
      id: uid('s'),
      memberId: input.memberId,
      planId: input.planId,
      planName: plan?.name ?? '—',
      startDate: input.startDate,
      endDate: addDays(input.startDate, plan?.days ?? 30),
      price: input.price,
      discount: input.discount,
      paid: input.paid,
      sessionsTotal: plan?.sessions,
      sessionsUsed: 0,
      createdAt: todayISO(),
    };
    const { id, ...rest } = created;
    void this.put(P.subscriptions, id, rest);
    if (input.paid > 0) {
      void this.put(P.payments, uid('pay'), {
        memberId: input.memberId, subscriptionId: id, amount: input.paid,
        method: input.method, date: todayISO(), note: input.note ?? '',
      });
    }
    return created;
  }

  renewSubscription(subId: string, input: Omit<NewSubInput, 'memberId'>): Subscription {
    const old = this.subscriptions().find((s) => s.id === subId);
    return this.newSubscription({ ...input, memberId: old?.memberId ?? '' });
  }

  /**
   * تجميد بمدة محددة. بيرجع سبب الرفض لو العملية مش مسموحة،
   * وبيحفظ تاريخ النهاية الأصلي عشان إلغاء التجميد يرجّعه بالظبط.
   */
  freeze(subId: string, days: number, reason = ''): { ok: boolean; message: string } {
    const sub = this.subscriptions().find((s) => s.id === subId);
    if (!sub) return { ok: false, message: 'الاشتراك مش موجود' };
    if (sub.frozenUntil && daysLeft(sub.frozenUntil) >= 0) {
      return { ok: false, message: 'الاشتراك موقوف بالفعل لحد ' + fmtDate(sub.frozenUntil) + ' — الغي التجميد الأول' };
    }
    if (daysLeft(sub.endDate) < 0) {
      return {
        ok: false,
        message: 'مينفعش تجمّد اشتراك منتهي — الاشتراك خلص من ' + Math.abs(daysLeft(sub.endDate)) + ' يوم. اعمل تجديد الأول وبعدها جمّد الجديد.',
      };
    }
    if ((sub.freezeCount ?? 0) >= MAX_FREEZES) {
      return { ok: false, message: 'الاشتراك اتجمّد ' + MAX_FREEZES + ' مرات قبل كده — الحد الأقصى للتجميد في الاشتراك الواحد' };
    }
    if (!days || days < 1 || days > 90) return { ok: false, message: 'مدة التجميد لازم تكون من ١ لـ ٩٠ يوم' };
    const originalEnd = sub.originalEnd ?? sub.endDate;
    void this.patch(P.subscriptions, subId, {
      frozenFrom: todayISO(),
      frozenUntil: addDays(todayISO(), days),
      originalEnd,
      endDate: addDays(originalEnd, days),
      freezeCount: (sub.freezeCount ?? 0) + 1,
      frozenReason: reason,
    });
    return { ok: true, message: 'تم تجميد ' + days + ' يوم — النهاية بقت ' + fmtDate(addDays(originalEnd, days)) };
  }

  /** إلغاء التجميد بيرجّع تاريخ النهاية الأصلي بالظبط، مش بيحسب ناقص */
  unfreeze(subId: string): { ok: boolean; message: string; restoredEnd: string } {
    const sub = this.subscriptions().find((s) => s.id === subId);
    if (!sub) return { ok: false, message: 'الاشتراك مش موجود', restoredEnd: '' };
    if (!sub.frozenUntil) return { ok: false, message: 'الاشتراك مش موقوف', restoredEnd: '' };
    const end = sub.originalEnd ?? sub.endDate;
    void this.patch(P.subscriptions, subId, {
      frozenUntil: null, frozenFrom: null, originalEnd: null, frozenReason: '', endDate: end,
    });
    return { ok: true, message: 'اتلغى التجميد — النهاية رجعت لـ ' + fmtDate(end), restoredEnd: end };
  }

  /** إرجاع اشتراك لحالته السابقة (زرار «تراجع») */
  restoreSub(subId: string, data: Record<string, unknown>) {
    const { id: _omit, ...rest } = data;
    void this.patch(P.subscriptions, subId, rest);
  }

  /**
   * اشتراك تاني لنفس العضو بيتداخل مع الفترة دي.
   * باقات الحصص الشخصية مسموح تتداخل مع الاشتراك الشهري (عضو عنده الاتنين)،
   * فالتعارض بيتحسب على الاشتراكات الزمنية بس.
   */
  overlapFor(memberId: string, startDate: string, endDate: string, ignoreSubId?: string): Subscription | undefined {
    return this.subscriptions().find((s) => {
      if (s.memberId !== memberId || s.id === ignoreSubId) return false;
      if (this.plan(s.planId)?.sessions) return false;
      return s.startDate <= endDate && s.endDate >= startDate;
    });
  }

  // ---------- expenses ----------
  addExpense(input: Omit<Expense, 'id'>): Expense {
    const created: Expense = { ...input, id: uid('exp') };
    const { id, ...rest } = created;
    void this.put(P.expenses, id, rest);
    return created;
  }

  updateExpense(id: string, patch: Partial<Expense>) {
    const { id: _omit, ...rest } = patch;
    void this.patch(P.expenses, id, rest);
  }

  deleteExpense(id: string) { void this.remove(P.expenses, id); }

  restoreExpense(e: Expense) {
    const { id, ...rest } = e;
    void this.put(P.expenses, id, rest);
  }

  expensesIn(from: string, to: string): Expense[] {
    return this.expenses().filter((e) => e.date >= from && e.date <= to);
  }

  paymentsIn(from: string, to: string): Payment[] {
    return this.payments().filter((p) => p.date >= from && p.date <= to);
  }

  /** التعاقدات اللي اتسجلت في الفترة (بتاريخ التعاقد مش تاريخ البداية) */
  subsCreatedIn(from: string, to: string): Subscription[] {
    return this.subscriptions().filter((s) => {
      const d = (s.createdAt || s.startDate).slice(0, 10);
      return d >= from && d <= to;
    });
  }

  // ---------- check-in ----------
  /**
   * تسجيل حضور. منع التكرار متطبّق على السيرفر مش على الشاشة بس:
   * معرّف المستند ثابت = c_<العضو>_<اليوم>، وقواعد فايرستور بترفض أي مستند مش بالشكل ده
   * وبترفض إنشاء مستند موجود بالفعل. الكتابة نفسها داخل transaction بتقرا الأول،
   * فأي محاولة تانية لنفس العضو في نفس اليوم بترجع خطأ من السيرفر.
   */
  async checkIn(memberId: string): Promise<{ ok: boolean; message: string; sub?: Subscription; already?: boolean; checkinId?: string }> {
    const st = this.statusOf(memberId);
    if (st.state === 'none') return { ok: false, message: 'مفيش اشتراك مسجل للعضو ده — لازم اشتراك الأول' };
    if (st.state === 'frozen') return { ok: false, message: 'الاشتراك موقوف لحد ' + st.sub!.frozenUntil, sub: st.sub };
    if (st.state === 'expired') return { ok: false, message: 'الاشتراك منتهي من ' + Math.abs(st.left) + ' يوم — محتاج تجديد', sub: st.sub };
    if (st.state === 'finished') return { ok: false, message: 'العضو خلّص كل الحصص المتاحة في الباقة', sub: st.sub };
    const today = todayISO();
    const dayOf = (c: Checkin) => c.date ?? c.at.slice(0, 10);
    const dup = this.checkins().find((c) => c.memberId === memberId && dayOf(c) === today);
    if (dup) return { ok: false, message: 'مسجل حضور النهاردة الساعة ' + new Date(dup.at).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }), sub: st.sub, already: true };

    const checkinId = 'c_' + memberId + '_' + today;
    const data = { memberId, date: today, at: nowLocalISO(), subscriptionId: st.sub!.id };
    try {
      if (this.demo) {
        if (this.checkins().some((c) => c.id === checkinId)) {
          return { ok: false, message: 'العضو ده مسجل حضور النهاردة — مينفعش يتسجل مرتين في نفس اليوم', sub: st.sub, already: true };
        }
        this.demoWrite(P.checkins, checkinId, data);
        if (st.sub!.sessionsTotal) void this.patch(P.subscriptions, st.sub!.id, { sessionsUsed: Math.min(st.sub!.sessionsTotal, st.sub!.sessionsUsed + 1) });
        return { ok: true, message: 'تم تسجيل الحضور', sub: st.sub, checkinId };
      }
      await runTransaction(fs, async (tx) => {
        const ref = doc(fs, P.checkins, checkinId);
        const snap = await tx.get(ref);
        if (snap.exists()) throw Object.assign(new Error('already-checked-in'), { code: 'already-checked-in' });
        tx.set(ref, this.clean(data));
      });
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      if (code === 'already-checked-in') {
        return { ok: false, message: 'العضو ده مسجل حضور النهاردة — مينفعش يتسجل مرتين في نفس اليوم', sub: st.sub, already: true };
      }
      if (code === 'permission-denied') {
        return { ok: false, message: 'السيرفر رفض التسجيل — العضو مسجل حضور النهاردة بالفعل', sub: st.sub, already: true };
      }
      this.fail(e);
      return { ok: false, message: 'مش قادر أسجل الحضور — راجع النت وجرّب تاني', sub: st.sub };
    }
    if (st.sub!.sessionsTotal) {
      void this.patch(P.subscriptions, st.sub!.id, { sessionsUsed: Math.min(st.sub!.sessionsTotal, st.sub!.sessionsUsed + 1) });
    }
    return { ok: true, message: 'تم تسجيل الحضور', sub: st.sub, checkinId };
  }

  undoCheckin(id: string) {
    const c = this.checkins().find((x) => x.id === id);
    void this.remove(P.checkins, id);
    if (c) {
      const sub = this.subscriptions().find((s) => s.id === c.subscriptionId);
      if (sub?.sessionsTotal && sub.sessionsUsed > 0) {
        void this.patch(P.subscriptions, sub.id, { sessionsUsed: sub.sessionsUsed - 1 });
      }
    }
  }

  // ---------- trainer sessions & dues ----------
  addPtSession(input: { trainerId: string; memberId: string; date: string; count: number; note?: string }) {
    const created: PtSession = { ...input, id: uid('pt') };
    const { id, ...rest } = created;
    void this.put(P.ptSessions, id, rest);
    return created;
  }

  deletePtSession(id: string) { void this.remove(P.ptSessions, id); }

  restorePtSession(p: PtSession) {
    const { id, ...rest } = p;
    void this.put(P.ptSessions, id, rest);
  }

  ptOf(trainerId: string, monthKey?: string): PtSession[] {
    return this.ptSessions().filter((p) => p.trainerId === trainerId && (!monthKey || p.date.slice(0, 7) === monthKey));
  }

  /** مستحقات المدرب = الراتب + (عدد الحصص × العمولة) */
  trainerDues(trainerId: string, monthKey?: string) {
    const t = this.trainer(trainerId);
    const sessions = this.ptOf(trainerId, monthKey).reduce((a, p) => a + (p.count || 0), 0);
    const commission = (t?.commission ?? 0) * sessions;
    return { sessions, commission, salary: t?.salary ?? 0, total: (t?.salary ?? 0) + commission };
  }

  // ---------- class bookings ----------
  /** حجز في حصة: لو فيه مكان يتأكد، لو مليان يدخل قايمة الانتظار */
  book(classId: string, memberId: string): { ok: boolean; message: string; waitPosition?: number } {
    const c = this.classes().find((x) => x.id === classId);
    if (!c) return { ok: false, message: 'الحصة مش موجودة' };
    const booked = c.memberIds ?? [];
    const wait = c.waitlist ?? [];
    if (booked.includes(memberId)) return { ok: false, message: 'العضو محجوز بالفعل في الحصة دي' };
    if (wait.includes(memberId)) return { ok: false, message: 'العضو في قايمة الانتظار بالفعل (رقم ' + (wait.indexOf(memberId) + 1) + ')' };
    if (booked.length < c.capacity) {
      void this.patch(P.classes, classId, { memberIds: [...booked, memberId] });
      return { ok: true, message: 'تم الحجز — المكان ' + (booked.length + 1) + ' من ' + c.capacity };
    }
    void this.patch(P.classes, classId, { waitlist: [...wait, memberId] });
    return { ok: true, message: 'الحصة مليانة — العضو دخل قايمة الانتظار رقم ' + (wait.length + 1), waitPosition: wait.length + 1 };
  }

  /** إلغاء حجز أو انتظار — وبيترقّي أول واحد في الانتظار تلقائي */
  cancelBooking(classId: string, memberId: string): { ok: boolean; message: string; promotedId?: string } {
    const c = this.classes().find((x) => x.id === classId);
    if (!c) return { ok: false, message: 'الحصة مش موجودة' };
    const booked = c.memberIds ?? [];
    const wait = c.waitlist ?? [];
    if (booked.includes(memberId)) {
      const rest = booked.filter((m) => m !== memberId);
      const promoted = wait[0];
      if (promoted) {
        void this.patch(P.classes, classId, { memberIds: [...rest, promoted], waitlist: wait.slice(1) });
        return { ok: true, message: 'اتلغى الحجز — و' + this.memberName(promoted) + ' اترقّى من الانتظار', promotedId: promoted };
      }
      void this.patch(P.classes, classId, { memberIds: rest });
      return { ok: true, message: 'اتلغى الحجز' };
    }
    if (wait.includes(memberId)) {
      void this.patch(P.classes, classId, { waitlist: wait.filter((m) => m !== memberId) });
      return { ok: true, message: 'اتشال من قايمة الانتظار' };
    }
    return { ok: false, message: 'العضو مش محجوز في الحصة دي' };
  }

  // ---------- check-out & occupancy ----------
  checkOut(checkinId: string) {
    void this.patch(P.checkins, checkinId, { outAt: new Date().toISOString() });
  }

  /** عدد اللي جوه الجيم دلوقتي (حضور النهاردة اللي لسه ما خرجوش) */
  readonly inside = computed(() => {
    const t = todayISO();
    return this.checkins().filter((c) => (c.date ?? c.at.slice(0, 10)) === t && !c.outAt).sort((a, b) => a.at.localeCompare(b.at));
  });

  /** متوسط عدد اللي جوه الجيم لكل ساعة من آخر ١٤ يوم — لمعرفة ساعات الذروة */
  readonly peakHours = computed(() => {
    const from = addDays(todayISO(), -14);
    const buckets = new Array(24).fill(0) as number[];
    const days = new Set<string>();
    for (const c of this.checkins()) {
      const d = c.date ?? c.at.slice(0, 10);
      if (d < from) continue;
      days.add(d);
      const h = new Date(c.at).getHours();
      buckets[h]++;
    }
    const n = Math.max(1, days.size);
    return buckets.map((count, hour) => ({ hour, avg: Math.round((count / n) * 10) / 10 }));
  });

  // ---------- measurements & program ----------
  addMeasurement(memberId: string, m: Measurement) {
    const member = this.member(memberId);
    if (!member) return;
    const list = [m, ...(member.measurements ?? [])].slice(0, 30);
    void this.patch(P.members, memberId, { measurements: list });
  }

  removeMeasurement(memberId: string, date: string) {
    const member = this.member(memberId);
    if (!member) return;
    void this.patch(P.members, memberId, { measurements: (member.measurements ?? []).filter((x) => x.date !== date) });
  }

  saveProgram(memberId: string, program: Program) {
    void this.patch(P.members, memberId, { program });
  }

  // ---------- referrals ----------
  findByReferralCode(code: string): Member | undefined {
    const c = code.trim().toLowerCase();
    if (!c) return undefined;
    return this.members().find((m) => (m.referralCode ?? '').toLowerCase() === c);
  }

  /** مكافأة الإحالة: تمديد اشتراك العضو المُحيل بأيام مجانية */
  rewardReferral(memberId: string, days: number): { ok: boolean; message: string } {
    const sub = this.currentSub(memberId);
    if (!sub) return { ok: false, message: 'العضو المُحيل ماعندوش اشتراك حالي' };
    const m = this.member(memberId);
    void this.patch(P.subscriptions, sub.id, { endDate: addDays(sub.endDate, days) });
    if (m) void this.patch(P.members, memberId, { referralRewardDays: (m.referralRewardDays ?? 0) + days });
    return { ok: true, message: 'اتضاف ' + days + ' يوم لـ ' + (m?.name ?? '') + ' — النهاية بقت ' + fmtDate(addDays(sub.endDate, days)) };
  }

  undoReferral(memberId: string, subId: string, prevEnd: string, days: number) {
    void this.patch(P.subscriptions, subId, { endDate: prevEnd });
    const m = this.member(memberId);
    if (m) void this.patch(P.members, memberId, { referralRewardDays: Math.max(0, (m.referralRewardDays ?? 0) - days) });
  }

  // ---------- shop ----------
  addProduct(p: Omit<Product, 'id'>): Product {
    const created: Product = { ...p, id: uid('prd') };
    const { id, ...rest } = created;
    void this.put(P.products, id, rest);
    return created;
  }

  updateProduct(id: string, patch: Partial<Product>) {
    const { id: _omit, ...rest } = patch;
    void this.patch(P.products, id, rest);
  }

  deleteProduct(id: string) { void this.remove(P.products, id); }

  restoreProduct(p: Product) {
    const { id, ...rest } = p;
    void this.put(P.products, id, rest);
  }

  /** بيع سريع من الاستقبال: بينقص المخزون ويسجل البيعة */
  sell(productId: string, qty: number, opts?: { memberId?: string; method?: ShopSale['method'] }): { ok: boolean; message: string; saleId?: string } {
    const p = this.products().find((x) => x.id === productId);
    if (!p) return { ok: false, message: 'المنتج مش موجود' };
    if (qty < 1) return { ok: false, message: 'الكمية لازم تكون ١ على الأقل' };
    if (p.stock < qty) return { ok: false, message: 'المخزون مش كفاية — المتاح ' + p.stock };
    const sale: ShopSale = {
      id: uid('sale'), productId, name: p.name, qty, price: p.price, total: p.price * qty,
      date: todayISO(), memberId: opts?.memberId, method: opts?.method ?? 'cash',
    };
    const { id, ...rest } = sale;
    void this.put(P.sales, id, rest);
    void this.patch(P.products, productId, { stock: p.stock - qty });
    return { ok: true, message: 'تم بيع ' + qty + ' × ' + p.name + ' = ' + fmtMoney(sale.total) + ' ج.م', saleId: id };
  }

  undoSale(saleId: string) {
    const sale = this.sales().find((s) => s.id === saleId);
    if (!sale) return;
    const p = this.products().find((x) => x.id === sale.productId);
    void this.remove(P.sales, saleId);
    if (p) void this.patch(P.products, sale.productId, { stock: p.stock + sale.qty });
  }

  readonly todayShop = computed(() => {
    const t = todayISO();
    return this.sales().filter((s) => s.date === t).reduce((a, s) => a + s.total, 0);
  });

  // ---------- debts ----------
  /** كل الاشتراكات اللي عليها باقي فلوس، الأقدم الأول */
  readonly debts = computed(() => {
    const t = todayISO();
    return this.subscriptions()
      .map((s) => {
        const remaining = Math.max(0, s.price - s.discount - s.paid);
        if (remaining <= 0) return null;
        const m = this.member(s.memberId);
        if (!m) return null;
        return {
          sub: s, member: m, remaining,
          late: s.endDate < t ? -daysLeft(s.endDate) : 0,
          overdue: s.endDate < t,
        };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.late - a.late || b.remaining - a.remaining);
  });

  readonly debtsTotal = computed(() => this.debts().reduce((a, d) => a + d.remaining, 0));

  /** تسجيل تحصيل على اشتراك: بيزود المدفوع ويسجل دفعة */
  collectDebt(subId: string, amount: number, method: Payment['method']) {
    const sub = this.subscriptions().find((s) => s.id === subId);
    if (!sub || amount <= 0) return;
    const paid = Math.min(sub.price - sub.discount, sub.paid + amount);
    void this.patch(P.subscriptions, subId, { paid });
    void this.put(P.payments, uid('pay'), {
      memberId: sub.memberId, subscriptionId: subId, amount, method, date: todayISO(), note: 'تحصيل باقي اشتراك',
    });
  }

  undoCollect(subId: string, prevPaid: number, paymentId?: string) {
    void this.patch(P.subscriptions, subId, { paid: prevPaid });
    if (paymentId) void this.remove(P.payments, paymentId);
  }

  /** دفعة من صفحة المدفوعات: بتتوزع على أقدم الاشتراكات اللي عليها باقي، والباقي يتسجل دفعة مقدمة */
  payMember(input: { memberId: string; parts: { amount: number; method: Payment['method'] }[]; date: string; note?: string }) {
    const mine = this.debts().filter((d) => d.member.id === input.memberId);
    const paidById = new Map<string, number>(mine.map((d) => [d.sub.id, d.sub.paid]));
    const total = input.parts.reduce((a, p) => a + p.amount, 0);
    let left = total;
    for (const d of mine) {
      if (left <= 0) break;
      const cur = paidById.get(d.sub.id) ?? d.sub.paid;
      const cap = d.sub.price - d.sub.discount;
      const take = Math.max(0, Math.min(cap - cur, left));
      if (take > 0) {
        paidById.set(d.sub.id, cur + take);
        void this.patch(P.subscriptions, d.sub.id, { paid: cur + take });
        left -= take;
      }
    }
    const note = input.note || (mine.length ? 'تحصيل باقي اشتراك' : '');
    for (const part of input.parts) {
      if (part.amount <= 0) continue;
      void this.put(P.payments, uid('pay'), {
        memberId: input.memberId, amount: part.amount, method: part.method, date: input.date, note,
      });
    }
  }

  // ---------- payments ----------
  addPayment(input: { memberId: string; amount: number; method: Payment['method']; note?: string; date?: string }) {
    void this.put(P.payments, uid('pay'), {
      memberId: input.memberId, amount: input.amount, method: input.method,
      date: input.date || todayISO(), note: input.note ?? '',
    });
  }

  // ---------- trainers & classes ----------
  addTrainer(t: Omit<Trainer, 'id'>) { void this.put(P.trainers, uid('t'), t); }
  updateTrainer(id: string, t: Partial<Trainer>) {
    const { id: _omit, ...rest } = t;
    void this.patch(P.trainers, id, rest);
  }
  deleteTrainer(id: string) { void this.remove(P.trainers, id); }

  addClass(c: Omit<GymClass, 'id' | 'memberIds'>) { void this.put(P.classes, uid('cl'), { ...c, memberIds: [] }); }
  updateClass(id: string, c: Partial<GymClass>) {
    const { id: _omit, ...rest } = c;
    void this.patch(P.classes, id, rest);
  }
  deleteClass(id: string) { void this.remove(P.classes, id); }

  toggleEnroll(classId: string, memberId: string) {
    const c = this.classes().find((x) => x.id === classId);
    if (!c) return;
    const ids = c.memberIds.includes(memberId)
      ? c.memberIds.filter((m) => m !== memberId)
      : c.memberIds.length < c.capacity ? [...c.memberIds, memberId] : c.memberIds;
    void this.patch(P.classes, classId, { memberIds: ids });
  }

  // ---------- settings ----------
  updateSettings(patch: Partial<Settings>) { void this.put(P.settings, 'main', patch); }

  // ---------- reminders (WhatsApp) ----------
  template(key: ReminderType | 'msgWelcome' | 'msgDebt' | 'msgCard' | 'msgDaily'): string {
    const st = this.settings() as unknown as Record<string, unknown>;
    const map: Record<string, string> = {
      welcome: 'msgWelcome', d7: 'msg7', d3: 'msg3', d0: 'msg0', renewal: 'msgRenewal',
      msgDebt: 'msgDebt', msgCard: 'msgCard', msgDaily: 'msgDaily',
    };
    const field = key in map ? map[key] : key;
    return (st[field] as string) || DEFAULT_TEMPLATES[field] || '';
  }

  updateTemplate(field: string, text: string) {
    void this.put(P.settings, 'main', { [field]: text });
  }

  wasSent(memberId: string, type: ReminderType, subscriptionId?: string): Reminder | undefined {
    return this.reminders().find(
      (r) => r.memberId === memberId && r.type === type && (type === 'welcome' || !subscriptionId || r.subscriptionId === subscriptionId),
    );
  }

  logReminder(memberId: string, type: ReminderType, subscriptionId?: string) {
    const m = this.member(memberId);
    if (!m) return;
    const created: Reminder = {
      id: uid('rem'), memberId, subscriptionId, type,
      sentAt: new Date().toISOString(), sentBy: this.auth.user()?.name ?? '', phone: m.phone,
    };
    const { id, ...rest } = created;
    void this.put(P.reminders, id, rest);
  }

  undoReminder(id: string) { void this.remove(P.reminders, id); }

  /** قوائم التذكيرات: مين محتاج رسالة النهاردة */
  readonly reminderBuckets = computed(() => {
    const alert = this.alertDays();
    const out: Record<ReminderType, { member: Member; sub?: Subscription; left: number }[]> = {
      welcome: [], d7: [], d3: [], d0: [], renewal: [],
    };
    const recentJoin = addDays(todayISO(), -14);
    for (const m of this.members()) {
      if (m.joinDate >= recentJoin) out.welcome.push({ member: m, sub: this.currentSub(m.id), left: 0 });
      const sub = this.currentSub(m.id);
      if (!sub) continue;
      const left = daysLeft(sub.endDate);
      const st = subState(sub, alert);
      if (st === 'frozen') continue;
      if (left < 0) {
        if (left >= -60) out.renewal.push({ member: m, sub, left });
      } else if (left === 0) out.d0.push({ member: m, sub, left });
      else if (left <= 3) out.d3.push({ member: m, sub, left });
      else if (left <= 7) out.d7.push({ member: m, sub, left });
    }
    out.d7.sort((a, b) => a.left - b.left);
    out.d3.sort((a, b) => a.left - b.left);
    out.renewal.sort((a, b) => a.left - b.left);
    return out;
  });

  pendingReminderCount = computed(() => {
    const b = this.reminderBuckets();
    return (['d7', 'd3', 'd0', 'renewal'] as ReminderType[]).reduce(
      (n, t) => n + b[t].filter((x) => !this.wasSent(x.member.id, t, x.sub?.id)).length,
      0,
    );
  });

  // ---------- at risk ----------
  /** أعضاء اشتراكهم قرب يخلص أو خلص وما بيحضروش — أهم قائمة للتجديد */
  readonly atRisk = computed(() => {
    const alert = this.alertDays();
    const t = todayISO();
    const from14 = addDays(t, -14);
    return this.members()
      .map((m) => {
        const sub = this.currentSub(m.id);
        if (!sub) return null;
        const left = daysLeft(sub.endDate);
        if (left > alert || left < -60) return null;
        const mine = this.checkins().filter((c) => c.memberId === m.id);
        const visits14 = mine.filter((c) => c.at.slice(0, 10) >= from14).length;
        const last = mine.reduce((acc, c) => (c.at > acc ? c.at : acc), '');
        const lastDays = last ? Math.abs(daysLeft(last.slice(0, 10))) : 999;
        if (visits14 > 0 && lastDays <= 7 && left > 3) return null;
        const state = subState(sub, alert);
        const risk = left < 0 ? 3 : left <= 3 ? 2 : 1;
        return {
          member: m, sub, left, visits14, lastDays, state,
          value: Math.max(0, sub.price - sub.discount),
          score: risk * 10 + Math.min(9, Math.floor(lastDays / 7)) + (visits14 === 0 ? 5 : 0),
        };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.score - a.score);
  });

  readonly atRiskValue = computed(() => this.atRisk().reduce((a, x) => a + x.value, 0));

  // ---------- reporting ----------
  attendanceByDay(days: number): { date: string; count: number }[] {
    const out: { date: string; count: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = addDays(todayISO(), -i);
      out.push({ date: d, count: this.checkins().filter((c) => c.at.slice(0, 10) === d).length });
    }
    return out;
  }

  revenueByMonth(months: number): { month: string; total: number }[] {
    const out: { month: string; total: number }[] = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      out.push({ month: mk, total: this.payments().filter((p) => p.date.slice(0, 7) === mk).reduce((a, p) => a + p.amount, 0) });
    }
    return out;
  }

  // ---------- seeding & backup ----------
  private async wipe() {
    if (this.demo) {
      const st = this.demoSt;
      st.members = []; st.plans = []; st.subscriptions = []; st.payments = []; st.checkins = [];
      st.expenses = []; st.reminders = []; st.ptSessions = []; st.products = []; st.sales = [];
      st.trainers = []; st.classes = [];
      this.startDemo();
      this.demoSave();
      return;
    }
    for (const coll of [P.members, P.plans, P.subscriptions, P.payments, P.checkins, P.expenses, P.reminders, P.ptSessions, P.products, P.sales, P.trainers, P.classes]) {
      const snap = await getDocs(collection(fs, coll));
      let batch = writeBatch(fs);
      let n = 0;
      for (const d of snap.docs) {
        batch.delete(d.ref);
        n++;
        if (n % 400 === 0) { await batch.commit(); batch = writeBatch(fs); }
      }
      if (n % 400 !== 0) await batch.commit();
    }
  }

  /**
   * تجربة مجانية لجيم (صاحب النظام بس): عدد أيام، أو null لإنهاء التجربة.
   * تاريخ النهاية بيتحفظ على مستند الجيم، فكل مستخدمين الجيم بيشوفوا نفس العدّاد.
   */
  async setGymTrial(gymId: string, days: number | null): Promise<boolean> {
    if (!gymId) return false;
    if (this.demo) { this.toast.show('التجربة بتتظبط من حساب صاحب النظام'); return false; }
    try {
      await setDoc(doc(fs, C.gyms, gymId), { trialEndsAt: days === null ? '' : addDays(todayISO(), days) }, { merge: true });
      this.toast.show(days === null ? 'اتقفلت التجربة' : `اتفتحت تجربة ${days} يوم`);
      return true;
    } catch (e) { this.fail(e); return false; }
  }

  /** مسح كل بيانات التشغيل (الأعضاء والاشتراكات...) — الحسابات والإعدادات بتفضل */
  async wipeData(): Promise<boolean> {
    try { await this.wipe(); this.toast.show('اتمسحت بيانات الديمو'); return true; }
    catch (e) { this.fail(e); return false; }
  }

  async seedDemo(force = false) {
    try {
      if (this.members().length > 0 && !force) {
        this.toast.show('البيانات موجودة بالفعل — استخدم الاسترجاع أو امسح الأول', 'err');
        return false;
      }
      const seed: DbState = buildSeed();
      if (this.demo) {
        this.demoState = seed;
        this.startDemo();
        this.demoSave();
        this.toast.show('تم تحميل بيانات الديمو');
        return true;
      }
      await this.wipe();
      const batch = writeBatch(fs);
      for (const m of seed.members) { const { id, ...rest } = m; batch.set(doc(fs, P.members, id), this.clean(rest)); }
      for (const p of seed.plans) { const { id, ...rest } = p; batch.set(doc(fs, P.plans, id), this.clean(rest)); }
      for (const s of seed.subscriptions) { const { id, ...rest } = s; batch.set(doc(fs, P.subscriptions, id), this.clean(rest)); }
      for (const p of seed.payments) { const { id, ...rest } = p; batch.set(doc(fs, P.payments, id), this.clean(rest)); }
      for (const c of seed.checkins) { const { id, ...rest } = c; batch.set(doc(fs, P.checkins, id), this.clean(rest)); }
      for (const e of seed.expenses ?? []) { const { id, ...rest } = e; batch.set(doc(fs, P.expenses, id), this.clean(rest)); }
      for (const t of seed.trainers) { const { id, ...rest } = t; batch.set(doc(fs, P.trainers, id), this.clean(rest)); }
      for (const g of seed.classes) { const { id, ...rest } = g; batch.set(doc(fs, P.classes, id), this.clean(rest)); }
      batch.set(doc(fs, P.settings, 'main'), seed.settings);
      await batch.commit();
      this.toast.show('تم تحميل بيانات الديمو');
      return true;
    } catch (e) {
      this.fail(e);
      return false;
    }
  }

  exportBackup(): string {
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      settings: this.settings(),
      members: this.members(),
      plans: this.plans(),
      subscriptions: this.subscriptions(),
      payments: this.payments(),
      checkins: this.checkins(),
      expenses: this.expenses(),
      reminders: this.reminders(),
      ptSessions: this.ptSessions(),
      products: this.products(),
      sales: this.sales(),
      trainers: this.trainers(),
      classes: this.classes(),
    });
  }

  async importBackup(json: string): Promise<boolean> {
    try {
      const data = JSON.parse(json) as Record<string, unknown>;
      if (this.demo) {
        const base = buildSeed();
        this.demoState = {
          ...base,
          members: (data['members'] as Member[]) ?? [],
          plans: (data['plans'] as Plan[]) ?? [],
          subscriptions: (data['subscriptions'] as Subscription[]) ?? [],
          payments: (data['payments'] as Payment[]) ?? [],
          checkins: (data['checkins'] as Checkin[]) ?? [],
          expenses: (data['expenses'] as Expense[]) ?? [],
          reminders: (data['reminders'] as Reminder[]) ?? [],
          ptSessions: (data['ptSessions'] as PtSession[]) ?? [],
          products: (data['products'] as Product[]) ?? [],
          sales: (data['sales'] as ShopSale[]) ?? [],
          trainers: (data['trainers'] as Trainer[]) ?? [],
          classes: (data['classes'] as GymClass[]) ?? [],
          settings: (data['settings'] as Settings) ?? base.settings,
        };
        this.startDemo();
        this.demoSave();
        this.toast.show('تم استرجاع النسخة الاحتياطية');
        return true;
      }
      await this.wipe();
      const map: Record<string, string> = {
        members: P.members, plans: P.plans, subscriptions: P.subscriptions, payments: P.payments,
        checkins: P.checkins, expenses: P.expenses, reminders: P.reminders, ptSessions: P.ptSessions,
        products: P.products, sales: P.sales, trainers: P.trainers, classes: P.classes,
      };
      let batch = writeBatch(fs);
      let n = 0;
      for (const [key, coll] of Object.entries(map)) {
        const rows = (data[key] as { id: string }[]) ?? [];
        for (const row of rows) {
          const { id, ...rest } = row;
          batch.set(doc(fs, coll, id), this.clean(rest));
          n++;
          if (n % 400 === 0) { await batch.commit(); batch = writeBatch(fs); }
        }
      }
      if (data['settings']) batch.set(doc(fs, P.settings, 'main'), data['settings'] as object);
      await batch.commit();
      this.toast.show('تم استرجاع النسخة الاحتياطية');
      return true;
    } catch (e) {
      this.fail(e);
      return false;
    }
  }
          }
