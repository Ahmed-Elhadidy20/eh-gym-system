import { computed, Injectable, signal } from '@angular/core';
import {
  EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, updateEmail, updatePassword,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { DEMO_GYM_ID, clearDemoSession, isDemoSession } from './demo';
import { Role, User } from './models';

const DOMAIN = '@ehgym.app';

interface ProfileDoc {
  name?: string;
  username?: string;
  role?: Role;
  gymId?: string;
  owner?: boolean;
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private current = signal<User | null>(null);
  private readySig = signal(false);

  readonly user = this.current.asReadonly();
  readonly ready = this.readySig.asReadonly();
  readonly isLoggedIn = computed(() => !!this.current());
  readonly role = computed<Role | null>(() => this.current()?.role ?? null);
  /** الجيم اللي المستخدم ده تابع ليه */
  readonly gymId = computed(() => this.current()?.gymId ?? '');
  /** صاحب النظام: هو الوحيد اللي بيشوف قايمة الجيمات وكل المستخدمين */
  readonly isOwner = computed(() => this.current()?.owner === true);
  /** مدير جيم أو صاحب النظام */
  readonly isAdmin = computed(() => this.isOwner() || this.current()?.role === 'admin');
  readonly canWrite = computed(() => {
    if (this.isOwner()) return true;
    const r = this.current()?.role;
    return r === 'admin' || r === 'reception' || r === 'cashier';
  });
  /** مينفعش يفتح شاشة المستخدمين والإعدادات */
  readonly canManageUsers = computed(() => this.isOwner() || this.current()?.role === 'admin');

  constructor() {
    // وضع الديمو: جلسة محلية باسم مدير الديمو — مفيش أي اتصال بـ Firebase Auth
    if (isDemoSession()) {
      this.current.set({
        id: 'u-demo', username: 'demo', name: 'مدير الجيم (ديمو)',
        role: 'admin', gymId: DEMO_GYM_ID, owner: false, pass: '',
      });
      this.readySig.set(true);
      return;
    }
    onAuthStateChanged(auth, async (fb) => {
      if (fb) await this.loadProfile(fb.uid, fb.email);
      else this.current.set(null);
      this.readySig.set(true);
    });
  }

  private async loadProfile(uid: string, email: string | null) {
    try {
      const snap = await getDoc(doc(db, 'gymUsers', uid));
      const data = snap.data() as ProfileDoc | undefined;
      this.current.set({
        id: uid,
        username: data?.username ?? (email ?? '').split('@')[0],
        name: data?.name ?? 'مستخدم',
        role: data?.role ?? 'viewer',
        gymId: data?.gymId ?? '',
        owner: data?.owner === true,
        pass: '',
      });
    } catch {
      this.current.set({
        id: uid, username: (email ?? '').split('@')[0], name: 'مستخدم',
        role: 'viewer', gymId: '', owner: false, pass: '',
      });
    }
  }

  /** بعد ما مدير الجيم يعدّل بيانات المستخدم الحالي */
  async reload() {
    if (isDemoSession()) return;
    const fb = auth.currentUser;
    if (fb) await this.loadProfile(fb.uid, fb.email);
  }

  whenReady(): Promise<void> {
    if (this.readySig()) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setInterval(() => {
        if (this.readySig()) { clearInterval(t); resolve(); }
      }, 60);
    });
  }

  /**
   * الدخول باسم المستخدم (المعتاد) أو بالإيميل الكامل.
   * الإيميل مفيد للمالك: لما يحوّل حسابه لإيميله الحقيقي بيقدر يسترجع كلمة المرور بنفسه.
   */
  async login(usernameOrEmail: string, pass: string): Promise<boolean> {
    const raw = usernameOrEmail.trim();
    const email = raw.includes('@') ? raw.toLowerCase() : raw.toLowerCase() + DOMAIN;
    try {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      await this.loadProfile(cred.user.uid, cred.user.email);
      return true;
    } catch {
      return false;
    }
  }

  /** رابط استرجاع كلمة المرور على الإيميل — مجاني بالكامل من Firebase. */
  async sendReset(email: string): Promise<boolean> {
    if (isDemoSession()) return false;
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return true;
    } catch {
      return false;
    }
  }

  /** تحويل حساب المالك لإيميله الحقيقي، عشان يقدر يسترجع كلمة المرور لو نسيها. */
  async changeEmail(newEmail: string, currentPass: string): Promise<string | null> {
    if (isDemoSession()) return 'الديمو مش بيغيّر حسابات حقيقية';
    const u = auth.currentUser;
    if (!u || !u.email) return 'مفيش حساب مفتوح';
    try {
      const cred = EmailAuthProvider.credential(u.email, currentPass);
      await reauthenticateWithCredential(u, cred);
      await updateEmail(u, newEmail.trim().toLowerCase());
      return null;
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') return 'كلمة المرور الحالية غلط';
      if (code === 'auth/email-already-in-use') return 'الإيميل ده مستخدم في حساب تاني';
      if (code === 'auth/invalid-email') return 'صيغة الإيميل غلط';
      return 'مقدرتش أغيّر الإيميل — جرّب تاني';
    }
  }

  async logout() {
    if (isDemoSession()) {
      clearDemoSession();
      this.current.set(null);
      this.readySig.set(true);
      return;
    }
    await signOut(auth);
  }

  async changePassword(newPass: string): Promise<boolean> {
    if (isDemoSession()) return false;
    const u = auth.currentUser;
    if (!u) return false;
    try { await updatePassword(u, newPass); return true; } catch { return false; }
  }
}
