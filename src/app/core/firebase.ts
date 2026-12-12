import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore, initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager,
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: 'AIzaSyAovxySfxsunpfb2Y7_Trv-6a0VNGCg8D8',
  authDomain: 'eh-gym-system.firebaseapp.com',
  projectId: 'eh-gym-system',
  storageBucket: 'eh-gym-system.firebasestorage.app',
  messagingSenderId: '806735760565',
  appId: '1:806735760565:web:89b8fbc0ab5232829502fc',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
/**
 * Persistent (offline) cache needs IndexedDB. Private browsing, WhatsApp's in-app
 * browser and some older WebViews block it, and initializeFirestore would throw and
 * leave a blank page. Fall back to an in-memory cache instead.
 */
function makeDb() {
  try {
    return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    try {
      return initializeFirestore(app, { localCache: memoryLocalCache() });
    } catch {
      return getFirestore(app);
    }
  }
}

export const db = makeDb();

export const C = {
  members: 'gymMembers',
  plans: 'gymPlans',
  subscriptions: 'gymSubscriptions',
  payments: 'gymPayments',
  checkins: 'gymCheckins',
  expenses: 'gymExpenses',
  reminders: 'gymReminders',
  ptSessions: 'gymPtSessions',
  products: 'gymProducts',
  sales: 'gymSales',
  trainers: 'gymTrainers',
  classes: 'gymClasses',
  users: 'gymUsers',
  settings: 'gymSettings',
  gyms: 'gyms',
};

/**
 * تعدد الجيمات: كل بيانات التشغيل بتتخزن جوه gyms/<gymId>/<collection>
 * والـ P بيرجّع المسار الصح حسب الجيم الحالي. المستخدمين وقائمة الجيمات عامة.
 */
let scope = 'main';
export function setGymScope(id: string) { scope = id; }
export function gymScope(): string { return scope; }
const GLOBAL_COLLS = new Set<string>([C.users, C.gyms]);
export const P = new Proxy(C, {
  get(target, key) {
    const base = (target as Record<string | symbol, unknown>)[key];
    if (typeof base !== 'string' || GLOBAL_COLLS.has(base)) return base;
    return `gyms/${scope}/${base}`;
  },
}) as typeof C;
