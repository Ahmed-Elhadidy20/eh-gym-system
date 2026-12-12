import { computed, Injectable, signal } from '@angular/core';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { Role, User } from './models';

const DOMAIN = '@ehgym.app';

@Injectable({ providedIn: 'root' })
export class Auth {
  private current = signal<User | null>(null);
  private readySig = signal(false);

  readonly user = this.current.asReadonly();
  readonly ready = this.readySig.asReadonly();
  readonly isLoggedIn = computed(() => !!this.current());
  readonly role = computed<Role | null>(() => this.current()?.role ?? null);
  readonly canWrite = computed(() => this.current()?.role === 'admin' || this.current()?.role === 'reception');
  readonly isAdmin = computed(() => this.current()?.role === 'admin');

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
      const data = snap.data() as { name?: string; username?: string; role?: Role } | undefined;
      this.current.set({
        id: uid,
        username: data?.username ?? (email ?? '').split('@')[0],
        name: data?.name ?? 'مستخدم',
        role: data?.role ?? 'viewer',
        pass: '',
      });
    } catch {
      this.current.set({ id: uid, username: (email ?? '').split('@')[0], name: 'مستخدم', role: 'viewer', pass: '' });
    }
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
