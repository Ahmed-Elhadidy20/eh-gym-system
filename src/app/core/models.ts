export type Role = 'admin' | 'reception' | 'cashier' | 'viewer';

export interface User {
  id: string;
  username: string;
  name: string;
  /** الدور جوه الجيم بتاعه هو بس — مفيش دور عام */
  role: Role;
  /** الجيم اللي المستخدم تابع ليه (فاضي = حساب مش مربوط بجيم) */
  gymId?: string;
  /** صاحب النظام: بيشوف كل الجيمات. العلم ده على بروفايله هو بس */
  owner?: boolean;
  pass: string;
}

export interface Member {
  id: string;
  code: string;
  name: string;
  phone: string;
  gender: 'male' | 'female';
  birthDate?: string;
  joinDate: string;
  notes?: string;
  active: boolean;
  /** صورة العضو (data URL مصغّرة) */
  photo?: string;
  nationalId?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  /** الهدف التدريبي */
  goal?: string;
  /** كود الإحالة الخاص بالعضو */
  referralCode?: string;
  /** مين رشّحه (كود أو id عضو) */
  referredBy?: string;
  /** أيام مجانية اتاخدت من الإحالة */
  referralRewardDays?: number;
  /** قياسات الجسم — الأحدث الأول */
  measurements?: Measurement[];
  program?: Program;
}

export interface Measurement {
  date: string;
  weight?: number;
  height?: number;
  bodyFat?: number;
  chest?: number;
  waist?: number;
  arm?: number;
  thigh?: number;
  note?: string;
}

export interface Program {
  title: string;
  training: string;
  nutrition: string;
  updatedAt: string;
  by?: string;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  category?: string;
}

export interface ShopSale {
  id: string;
  productId: string;
  name: string;
  qty: number;
  price: number;
  total: number;
  date: string;
  memberId?: string;
  method: 'cash' | 'card' | 'wallet';
}

/** حصة شخصية اتسجلت لمدرب — أساس حساب مستحقاته */
export interface PtSession {
  id: string;
  trainerId: string;
  memberId: string;
  date: string;
  count: number;
  note?: string;
}

export interface Plan {
  id: string;
  name: string;
  days: number;
  price: number;
  sessions?: number;
  popular?: boolean;
}

export interface Subscription {
  id: string;
  memberId: string;
  planId: string;
  planName: string;
  startDate: string;
  endDate: string;
  price: number;
  discount: number;
  paid: number;
  sessionsTotal?: number;
  sessionsUsed: number;
  frozenUntil?: string;
  /** أول يوم تجميد — بيتشال لما التجميد يتلغي */
  frozenFrom?: string;
  /** تاريخ النهاية الأصلي قبل التجميد — بيرجع بالظبط عند إلغاء التجميد */
  originalEnd?: string;
  frozenReason?: string;
  freezeCount?: number;
  createdAt: string;
}

export type ExpenseCategory = 'rent' | 'salaries' | 'electricity' | 'maintenance' | 'marketing' | 'other';

export interface Expense {
  id: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  method?: 'cash' | 'card' | 'wallet';
  note?: string;
}

export interface Payment {
  id: string;
  memberId: string;
  subscriptionId?: string;
  amount: number;
  method: 'cash' | 'card' | 'wallet';
  date: string;
  note?: string;
}

export interface Checkin {
  id: string;
  memberId: string;
  /** يوم الحضور بتوقيت الجهاز (YYYY-MM-DD) — هو أساس منع التسجيل مرتين في نفس اليوم */
  date: string;
  at: string;
  subscriptionId?: string;
  /** وقت الخروج — بيحسب عدد اللي جوه الجيم دلوقتي */
  outAt?: string;
}

export interface Trainer {
  id: string;
  name: string;
  phone: string;
  specialty: string;
  salary: number;
  /** عمولة الحصة الشخصية بالجنيه */
  commission?: number;
}

export interface GymClass {
  id: string;
  name: string;
  trainerId: string;
  day: number;
  time: string;
  duration: number;
  capacity: number;
  memberIds: string[];
  /** قايمة الانتظار بالترتيب */
  waitlist?: string[];
}

export type ReminderType = 'welcome' | 'd7' | 'd3' | 'd0' | 'renewal';

export interface Reminder {
  id: string;
  memberId: string;
  subscriptionId?: string;
  type: ReminderType;
  sentAt: string;
  sentBy: string;
  phone: string;
}

export interface Gym {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  createdAt: string;
  /** uid صاحب النظام اللي عمل الجيم */
  ownerUid?: string;
  /** uid → role داخل الجيم ده (مصدر الحقيقة للعزل: القواعد بتقرا الخريطة دي) */
  members?: Record<string, string>;
  /** آخر يوم في حساب التجربة (فاضي = جيم مدفوع/دائم) */
  trialEndsAt?: string;
}

export interface Settings {
  gymName: string;
  phone: string;
  address: string;
  expiryAlertDays: number;
  openTime: string;
  closeTime: string;
  /** قوالب رسايل الواتساب */
  msgWelcome?: string;
  msg7?: string;
  msg3?: string;
  msg0?: string;
  msgRenewal?: string;
  msgDebt?: string;
  msgCard?: string;
  msgDaily?: string;
  /** رقم صاحب الجيم اللي بيوصله التقرير اليومي */
  ownerPhone?: string;
}

export interface DbState {
  version: number;
  members: Member[];
  plans: Plan[];
  subscriptions: Subscription[];
  payments: Payment[];
  checkins: Checkin[];
  expenses: Expense[];
  reminders: Reminder[];
  ptSessions: PtSession[];
  products: Product[];
  sales: ShopSale[];
  trainers: Trainer[];
  classes: GymClass[];
  users: User[];
  settings: Settings;
  seq: number;
}
