import { computed, Injectable, signal } from '@angular/core';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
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

  async login(username: string, pass: string): Promise<boolean> {
    try {
      const cred = await signInWithEmailAndPassword(auth, username.trim().toLowerCase() + DOMAIN, pass);
      await this.loadProfile(cred.user.uid, cred.user.email);
      return true;
    } catch {
      return false;
    }
  }

  async logout() {
    await signOut(auth);
  }

  async changePassword(newPass: string): Promise<boolean> {
    const u = auth.currentUser;
    if (!u) return false;
    try { await updatePassword(u, newPass); return true; } catch { return false; }
  }
}
