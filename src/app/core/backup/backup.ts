import { Injectable, computed, inject, signal } from '@angular/core';
import { GoogleAuthProvider, getAuth, signInWithPopup, signOut, User as FbUser } from 'firebase/auth';
import { deleteApp, initializeApp } from 'firebase/app';
import { firebaseConfig } from '../firebase';
import { Db } from '../store';

/**
 * نسخ احتياطي محمول بين الأنظمة (جيم / صيدلية / عيادة / كاشير):
 * - نسخة محلية دايمًا على الجهاز (IndexedDB) — شغالة من غير نت ومن غير حساب.
 * - نسخة على Google Drive في مساحة التطبيق (appDataFolder) لو المستخدم سجل بجوجل.
 * - استرجاع أوتوماتيك لأحدث نسخة على أي جهاز، بعد تأكيد قبل الكتابة فوق داتا موجودة.
 *
 * صيغة الملف ثابتة: { format: 'eh-backup/1', app, gymId, gymName, exportedAt, counts, data }
 */

const DB_NAME = 'eh-backup';
const STORE = 'kv';
const LOCAL_KEY = 'local-backup';
const META_KEY = 'backup-meta';
const SCOPES = ['https://www.googleapis.com/auth/drive.appdata'];

/**
 * ربط درايف بيفتح نافذة جوجل. لو استخدمنا auth الأساسي، الجلسة بتتبدّل بحساب جوجل
 * والمستخدم بيطلع «مش مربوط بأي جيم». فبنستخدم نسخة Firebase تانية للربط بس.
 */
const DRIVE_APP = 'eh-drive-link';
const driveAuth = () => getAuth(initializeApp(firebaseConfig, DRIVE_APP));

export interface BackupMeta {
  lastLocalAt?: string;
  lastDriveAt?: string;
  lastDriveFileId?: string;
  lastBytes?: number;
  googleEmail?: string;
  pendingUpload?: boolean;
}

export interface BackupFile {
  format: 'eh-backup/1';
  app: string;
  gymId: string;
  gymName: string;
  exportedAt: string;
  counts: Record<string, number>;
  data: Record<string, unknown>;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

@Injectable({ providedIn: 'root' })
export class Backup {
  private db = inject(Db);

  readonly meta = signal<BackupMeta>({});
  readonly busy = signal(false);
  readonly googleUser = signal<{ email: string; name: string } | null>(null);
  readonly message = signal('');
  private token: string | null = null;
  private tokenAt = 0;
  private autoStarted = false;

  readonly lastLocalAt = computed(() => this.meta().lastLocalAt ?? '');
  readonly lastDriveAt = computed(() => this.meta().lastDriveAt ?? '');
  readonly driveReady = computed(() => !!this.googleUser() && !!this.meta().lastDriveFileId);

  async loadMeta(): Promise<void> {
    try {
      const m = await idbGet<BackupMeta>(META_KEY);
      if (m) this.meta.set(m);
    } catch { /* أول مرة */ }
  }

  private async saveMeta(patch: Partial<BackupMeta>): Promise<void> {
    const next = { ...this.meta(), ...patch };
    this.meta.set(next);
    try { await idbSet(META_KEY, next); } catch { /* ignore */ }
  }

  /** يبني ملف النسخة من بيانات الجيم الحالية */
  payload(): BackupFile {
    const data = JSON.parse(this.db.exportBackup()) as Record<string, unknown>;
    const counts: Record<string, number> = {};
    for (const [k, v] of Object.entries(data)) if (Array.isArray(v)) counts[k] = v.length;
    return {
      format: 'eh-backup/1',
      app: 'gym',
      gymId: this.db.currentGymId(),
      gymName: this.db.settings().gymName || this.db.currentGym()?.name || '',
      exportedAt: new Date().toISOString(),
      counts,
      data,
    };
  }

  /** نسخة محلية على الجهاز — بتشتغل من غير نت */
  async saveLocal(): Promise<boolean> {
    try {
      const file = this.payload();
      await idbSet(LOCAL_KEY, file);
      await this.saveMeta({ lastLocalAt: file.exportedAt, lastBytes: JSON.stringify(file).length });
      return true;
    } catch (e) {
      this.message.set('مش قادر أكتب النسخة المحلية على الجهاز');
      return false;
    }
  }

  async readLocal(): Promise<BackupFile | null> {
    try { return (await idbGet<BackupFile>(LOCAL_KEY)) ?? null; } catch { return null; }
  }

  // ---------- Google ----------
  async signInGoogle(): Promise<boolean> {
    this.busy.set(true);
    this.message.set('');
    try {
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/drive.appdata');
      provider.setCustomParameters({ prompt: 'consent' });
      const cred = await signInWithPopup(driveAuth(), provider);
      const token = (cred as unknown as { _tokenResponse?: { oauthAccessToken?: string } })._tokenResponse?.oauthAccessToken;
      const access = token ?? (await cred.user.getIdToken());
      this.token = access;
      this.tokenAt = Date.now();
      this.googleUser.set({ email: cred.user.email ?? '', name: cred.user.displayName ?? '' });
      await this.saveMeta({ googleEmail: cred.user.email ?? '' });
      return true;
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      this.message.set(
        code === 'auth/operation-not-allowed' ? 'تسجيل الدخول بجوجل مش مفعّل في المشروع (محتاج تفعيله من Firebase Console)'
          : code === 'auth/popup-closed-by-user' ? 'اتقفلت نافذة جوجل قبل ما تخلص'
            : 'مش قادر أسجل بجوجل — ' + code,
      );
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async signOutGoogle(): Promise<void> {
    this.token = null;
    this.googleUser.set(null);
    try { await signOut(driveAuth()); } catch { /* ignore */ }
  }

  private async driveToken(): Promise<string | null> {
    if (this.token && Date.now() - this.tokenAt < 50 * 60 * 1000) return this.token;
    return null;
  }

  private fileName(): string { return `eh-backup-${this.db.currentGymId() || 'gym'}.json`; }

  private async findDriveFile(token: string): Promise<{ id: string; modifiedTime: string } | null> {
    const q = encodeURIComponent(`name='${this.fileName()}' and trashed=false`);
    const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime,size)&pageSize=5`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error('drive-list-' + res.status);
    const j = await res.json() as { files?: { id: string; modifiedTime: string }[] };
    return j.files && j.files.length ? j.files[0] : null;
  }

  async uploadDrive(): Promise<boolean> {
    const token = await this.driveToken();
    if (!token) { this.message.set('سجّل بجوجل الأول عشان النسخة تطلع على درايف'); return false; }
    this.busy.set(true);
    try {
      const file = this.payload();
      const body = JSON.stringify(file);
      const existing = await this.findDriveFile(token);
      if (existing) {
        const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=media`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body,
        });
        if (!res.ok) throw new Error('drive-update-' + res.status);
      } else {
        const boundary = 'eh-backup-' + Date.now();
        const meta = JSON.stringify({ name: this.fileName(), parents: ['appDataFolder'], mimeType: 'application/json' });
        const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
        const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
          body: multipart,
        });
        if (!res.ok) throw new Error('drive-create-' + res.status);
        const created = await res.json() as { id: string };
        await this.saveMeta({ lastDriveFileId: created.id });
      }
      await this.saveMeta({ lastDriveAt: file.exportedAt, pendingUpload: false, lastBytes: body.length });
      this.message.set('النسخة طلعت على درايف');
      return true;
    } catch (e) {
      await this.saveMeta({ pendingUpload: true });
      this.message.set('مش قادر أرفع على درايف دلوقتي — هحاول تاني أول ما النت يرجع');
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** أحدث نسخة على درايف (من غير ما تكتب حاجة) */
  async peekDrive(): Promise<BackupFile | null> {
    const token = await this.driveToken();
    if (!token) return null;
    try {
      const f = await this.findDriveFile(token);
      if (!f) return null;
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return null;
      const file = await res.json() as BackupFile;
      await this.saveMeta({ lastDriveFileId: f.id });
      return file;
    } catch { return null; }
  }

  /** نسخة كاملة: محلية + درايف (لو داخل بجوجل) */
  async backupNow(): Promise<void> {
    this.busy.set(true);
    this.message.set('');
    const local = await this.saveLocal();
    let drive = false;
    if (this.googleUser()) drive = await this.uploadDrive();
    if (local) this.message.set(drive ? 'اتعملت نسخة على الجهاز وعلى درايف' : 'اتعملت نسخة على الجهاز');
    this.busy.set(false);
  }

  /** استرجاع ملف نسخة في الداتا الحالية */
  async restore(file: BackupFile, force = false): Promise<boolean> {
    if (file.format !== 'eh-backup/1' || !file.data) { this.message.set('الملف مش نسخة صالحة'); return false; }
    if (!force && this.db.members().length > 0) return false;
    const ok = await this.db.importBackup(JSON.stringify(file.data));
    this.message.set(ok ? 'تم الاسترجاع من النسخة' : 'الملف مش صالح');
    return ok;
  }

  /** أول ما النظام يفتح: نسخة محلية لو النهاردة لسه مفيش، ومحاولة رفع المعلّق */
  async autoStart(): Promise<void> {
    if (this.autoStarted) return;
    this.autoStarted = true;
    await this.loadMeta();
    const lastIso = this.meta().lastLocalAt;
    const last = lastIso ? new Date(lastIso) : null;
    const stale = !last || Date.now() - last.getTime() > 20 * 60 * 60 * 1000;
    if (stale && this.db.members().length) await this.saveLocal();
    window.addEventListener('online', () => { void this.retryPending(); });
  }

  async retryPending(): Promise<void> {
    if (!this.meta().pendingUpload || !this.googleUser()) return;
    await this.uploadDrive();
  }
}
