import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, getAuth, signOut } from 'firebase/auth';
import { Auth } from '../core/auth';
import { db as fs, firebaseConfig } from '../core/firebase';
import { Role, User } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { Confirm } from '../core/confirm';
import { Icon } from '../shared/icon';
import { BackupCard } from '../core/backup/backup-card';

@Component({
  selector: 'app-settings',
  imports: [FormsModule, Icon, BackupCard],
  template: `
    <div class="split">
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        @if (auth.canManageUsers()) {
          <div class="card">
            <div class="card-head"><h3>بيانات الجيم</h3></div>
            <div class="card-body">
              <div class="form-grid">
                <div class="field full"><label>اسم الجيم</label><input [(ngModel)]="s.gymName" /></div>
                <div class="field"><label>الموبايل</label><input [(ngModel)]="s.phone" dir="ltr" /></div>
                <div class="field"><label>العنوان</label><input [(ngModel)]="s.address" /></div>
                <div class="field"><label>يفتح</label><input type="time" [(ngModel)]="s.openTime" /></div>
                <div class="field"><label>يقفل</label><input type="time" [(ngModel)]="s.closeTime" /></div>
                <div class="field">
                  <label>رقم صاحب الجيم (تقرير واتساب اليومي)</label>
                  <input [(ngModel)]="s.ownerPhone" dir="ltr" placeholder="01xxxxxxxxx" />
                </div>
                <div class="field">
                  <label>تنبيه قبل انتهاء الاشتراك (أيام)</label>
                  <input type="number" [(ngModel)]="s.expiryAlertDays" min="1" max="60" />
                </div>
              </div>
              <div style="margin-top:16px"><button class="btn" (click)="saveSettings()">حفظ الإعدادات</button></div>
            </div>
          </div>
        }

        @if (auth.isOwner()) {
          <div class="card">
            <div class="card-head"><h3>الجيمات</h3></div>
            <div class="card-body">
              <p class="cell-sub" style="margin:0 0 12px">
                الشاشة دي لحسابك إنت بس. كل جيم بياناته لوحده: الأعضاء والاشتراكات والمدفوعات والمخزن والإعدادات والمستخدمين.
              </p>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>الجيم</th><th>تاريخ الإنشاء</th><th>مستخدمين</th><th>التجربة</th><th></th></tr></thead>
                  <tbody>
                    @for (g of db.gyms(); track g.id) {
                      <tr>
                        <td class="cell-main">{{ g.name }}
                          @if (g.id === db.currentGymId()) { <span class="badge green" style="margin-inline-start:8px">الحالي</span> }
                        </td>
                        <td class="cell-sub">{{ g.createdAt }}</td>
                        <td class="cell-sub">{{ membersCount(g.members) }}</td>
                        <td class="cell-sub">
                          @if (g.trialEndsAt) {
                            <span [class]="'badge ' + (trialLeft(g.trialEndsAt) > 0 ? 'blue' : 'slate')">
                              {{ trialLeft(g.trialEndsAt) > 0 ? 'فاضل ' + trialLeft(g.trialEndsAt) + ' يوم' : 'خلصت' }}
                            </span>
                          } @else { <span>دائم</span> }
                        </td>
                        <td>
                          <div class="row-actions">
                            @if (g.id !== db.currentGymId()) {
                              <button class="btn sm ghost" (click)="db.switchGym(g.id)">افتح</button>
                            } @else { <span class="cell-sub">مفتوح</span> }
                            @if (!g.trialEndsAt || trialLeft(g.trialEndsAt) <= 0) {
                              <button class="btn sm ghost" (click)="setTrial(g.id, 14)">تجربة ١٤ يوم</button>
                            } @else {
                              <button class="btn sm ghost" (click)="setTrial(g.id, null)">قفل التجربة</button>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <div class="form-grid" style="margin-top:16px">
                <div class="field"><label>جيم جديد</label><input [(ngModel)]="newGymName" placeholder="مثال: جيم أبطال المهندسين" /></div>
                <div class="field" style="display:flex;align-items:flex-end">
                  <button class="btn" (click)="addGym()"><app-icon name="plus" /> أضف جيم وافتحه</button>
                </div>
              </div>
            </div>
          </div>
        }

        @if (auth.canManageUsers()) {
          <div class="card">
            <div class="card-head">
              <h3>المستخدمين والصلاحيات</h3>
              <div class="spacer"></div>
              <button class="btn sm" (click)="openNewUser()"><app-icon name="plus" /> مستخدم جديد</button>
            </div>
            <div class="card-body">
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>الاسم</th>
                      <th>اسم المستخدم</th>
                      @if (auth.isOwner()) { <th>الجيم</th> }
                      <th>الصلاحية</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (u of db.users(); track u.id) {
                      <tr>
                        <td class="cell-main">{{ u.name }}</td>
                        <td dir="ltr" style="text-align:right">{{ u.username }}</td>
                        @if (auth.isOwner()) { <td class="cell-sub">{{ gymName(u.gymId) }}</td> }
                        <td><span [class]="'badge ' + roleClass(u.role)">{{ roleLabel(u.role) }}</span></td>
                        <td>
                          <div class="row-actions">
                            @if (u.id === auth.user()?.id) { <span class="cell-sub">أنت</span> }
                            <button class="btn sm ghost" (click)="openUser(u)">تعديل</button>
                            @if (u.id !== auth.user()?.id) {
                              <button class="btn sm ghost" (click)="removeUser(u)">إزالة</button>
                            }
                          </div>
                        </td>
                      </tr>
                    } @empty {
                      <tr><td colspan="5" class="cell-sub">مفيش مستخدمين غيرك في الجيم ده</td></tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="cell-sub" style="margin-top:10px">
                الصلاحيات محمية على مستوى البيانات نفسها (Firestore Rules): مستخدم الجيم ميشوفش ولا يعدّل أي حاجة في جيم تاني.
              </p>
            </div>
          </div>
        }
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="card">
          <div class="card-head"><h3>كلمة المرور</h3></div>
          <div class="card-body">
            <div class="form-grid">
              <div class="field full"><label>كلمة مرور جديدة</label><input type="password" [(ngModel)]="newPass" /></div>
              <div class="field full"><label>تأكيد كلمة المرور</label><input type="password" [(ngModel)]="newPass2" /></div>
            </div>
            <div style="margin-top:12px"><button class="btn ghost" (click)="changePass()">تغيير كلمة المرور</button></div>
          </div>
        </div>

        @if (auth.isAdmin()) {
          <div class="card">
            <div class="card-head"><h3>إيميل الاسترجاع</h3></div>
            <div class="card-body">
              <p style="margin:0 0 10px;font-size:13.5px;color:#475569;line-height:1.8">
                حوّل حسابك لإيميلك الحقيقي عشان لو نسيت كلمة المرور تقدر تعيّن واحدة جديدة بنفسك من شاشة الدخول
                («نسيت كلمة المرور؟»). من غير الإيميل ده، استرجاع الباسورد محتاج صاحب النظام.
              </p>
              <div class="form-grid">
                <div class="field full"><label>الإيميل</label><input type="email" [(ngModel)]="recoveryEmail" placeholder="name@example.com" /></div>
                <div class="field full"><label>كلمة المرور الحالية (للتأكيد)</label><input type="password" [(ngModel)]="recoveryPass" /></div>
              </div>
              @if (recoveryMsg()) { <div style="margin-top:8px;font-size:13px">{{ recoveryMsg() }}</div> }
              <div style="margin-top:12px"><button class="btn ghost" (click)="saveRecoveryEmail()">حفظ الإيميل</button></div>
            </div>
          </div>
        }

        @if (auth.isAdmin() && !db.demo) { <app-backup-card /> }

        <div class="card">
          <div class="card-head"><h3>عن النظام</h3></div>
          <div class="card-body" style="font-size:13.5px;color:#475569;line-height:1.9">
            <p><b>نظام إدارة الجيم</b> — نسخة تجريبية للعرض والبيع.</p>
            <p>البيانات متزامنة على Firebase (Firestore) مع تسجيل دخول حقيقي، والكاش المحلي للقراءة السريعة ووقت انقطاع النت.</p>
          </div>
        </div>
      </div>
    </div>

    @if (newOpen()) {
      <div class="overlay" (click)="newOpen.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>مستخدم جديد</h3>
            <button class="icon-btn" (click)="newOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field full"><label>الاسم</label><input [(ngModel)]="nForm.name" /></div>
              <div class="field"><label>اسم المستخدم</label><input [(ngModel)]="nForm.username" dir="ltr" /></div>
              <div class="field">
                <label>الصلاحية</label>
                <select [(ngModel)]="nForm.role">
                  <option value="reception">استقبال</option>
                  <option value="cashier">كاشير</option>
                  <option value="admin">مدير</option>
                  <option value="viewer">عرض تجريبي (قراءة فقط)</option>
                </select>
              </div>
              <div class="field full">
                <label>الجيم</label>
                @if (auth.isOwner()) {
                  <select [(ngModel)]="nForm.gymId">
                    @for (g of db.gyms(); track g.id) { <option [value]="g.id">{{ g.name }}</option> }
                  </select>
                } @else {
                  <input [value]="gymName(auth.gymId())" disabled />
                }
              </div>
              <div class="field full"><label>كلمة المرور (٦ حروف على الأقل)</label><input [(ngModel)]="nForm.pass" type="text" /></div>
            </div>
            @if (nErr()) { <div class="err-msg" style="margin-top:10px">{{ nErr() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" [disabled]="nBusy()" (click)="createUser()">{{ nBusy() ? 'جاري الإنشاء...' : 'إنشاء الحساب' }}</button>
            <button class="btn ghost" (click)="newOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }

    @if (userOpen()) {
      <div class="overlay" (click)="userOpen.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>تعديل مستخدم</h3>
            <button class="icon-btn" (click)="userOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field full"><label>الاسم</label><input [(ngModel)]="uForm.name" /></div>
              <div class="field full">
                <label>الصلاحية</label>
                <select [(ngModel)]="uForm.role">
                  <option value="admin">مدير — كل الصلاحيات</option>
                  <option value="reception">استقبال — اشتراكات وحضور ومدفوعات</option>
                  <option value="cashier">كاشير — حضور ومدفوعات ومتجر</option>
                  <option value="viewer">عرض تجريبي — قراءة فقط</option>
                </select>
              </div>
              @if (auth.isOwner()) {
                <div class="field full">
                  <label>الجيم</label>
                  <select [(ngModel)]="uForm.gymId">
                    @for (g of db.gyms(); track g.id) { <option [value]="g.id">{{ g.name }}</option> }
                  </select>
                </div>
              }
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="saveUser()">حفظ</button>
            <button class="btn ghost" (click)="userOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class SettingsPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);
  private confirm = inject(Confirm);

  s = { ...this.db.settings() };
  userOpen = signal(false);
  editingUser = signal<User | null>(null);
  uForm: { name: string; role: Role; gymId: string } = { name: '', role: 'reception', gymId: '' };
  newPass = '';
  recoveryEmail = '';
  recoveryPass = '';
  recoveryMsg = signal('');
  newPass2 = '';
  newOpen = signal(false);
  nBusy = signal(false);
  nErr = signal('');
  nForm: { name: string; username: string; role: Role; pass: string; gymId: string } = { name: '', username: '', role: 'reception', pass: '', gymId: '' };
  newGymName = '';

  readonly myGymName = computed(() => this.db.currentGym()?.name ?? '');

  roleLabel(r: Role) {
    return r === 'admin' ? 'مدير' : r === 'reception' ? 'استقبال' : r === 'cashier' ? 'كاشير' : 'عرض تجريبي';
  }

  roleClass(r: Role) {
    return r === 'admin' ? 'green' : r === 'reception' || r === 'cashier' ? 'blue' : 'slate';
  }

  gymName(id?: string): string {
    if (!id) return '— مش مربوط بجيم';
    return this.db.gyms().find((g) => g.id === id)?.name ?? id;
  }

  /** فاضل كام يوم في تجربة الجيم (0 = خلصت) */
  trialLeft(end: string): number {
    return Math.max(0, Math.ceil((Date.parse(end) - Date.now()) / 86400000));
  }

  async setTrial(gymId: string, days: number | null) {
    const ok = await this.db.setGymTrial(gymId, days);
    if (ok && days !== null) this.toast.show(`التجربة اتفتحت ${days} يوم — المستخدم هيفتح النظام عادي`);
  }

  membersCount(m?: Record<string, string>): number {
    return m ? Object.keys(m).length : 0;
  }

  async addGym() {
    const n = this.newGymName.trim();
    if (!n) { this.toast.show('اكتب اسم الجيم', 'err'); return; }
    const ok = await this.db.createGym(n);
    if (ok) {
      this.newGymName = '';
      this.s = { ...this.db.settings() };
      this.toast.show('اتعمل الجيم وفتحناه — ابدأ ضيف أعضاؤه ومستخدمينه');
    }
  }

  saveSettings() {
    if (!this.s.gymName.trim()) { this.toast.show('اسم الجيم مطلوب', 'err'); return; }
    this.db.updateSettings({ ...this.s, expiryAlertDays: Number(this.s.expiryAlertDays) || 7 });
    this.toast.show('تم حفظ الإعدادات');
  }

  openUser(u: User) {
    this.editingUser.set(u);
    this.uForm = { name: u.name, role: u.role, gymId: u.gymId || this.db.currentGymId() };
    this.userOpen.set(true);
  }

  async saveUser() {
    const u = this.editingUser();
    if (!u) return;
    if (!this.uForm.name.trim()) { this.toast.show('اكتب الاسم', 'err'); return; }
    const gymId = this.auth.isOwner() ? this.uForm.gymId : this.auth.gymId();
    const ok = await this.db.saveGymUser(u.id, { name: this.uForm.name.trim(), role: this.uForm.role, gymId });
    this.toast.show(ok ? 'تم تعديل المستخدم' : 'مش قادر أعدّل المستخدم', ok ? 'ok' : 'err');
    if (ok) this.userOpen.set(false);
  }

  async removeUser(u: User) {
    const gymId = u.gymId || this.auth.gymId();
    const ok = await this.confirm.ask(
      `إزالة ${u.name} من الجيم؟\nهيقدر يدخل بحسابه بس مش هيشوف أي بيانات لحد ما تضيفه لجيم تاني.`,
      { title: 'إزالة مستخدم', okLabel: 'نعم، شيله' },
    );
    if (!ok) return;
    const done = await this.db.removeGymUser(u.id, gymId);
    this.toast.show(done ? 'اتشال من الجيم' : 'مش قادر أشيله', done ? 'ok' : 'err');
  }

  openNewUser() {
    this.nForm = {
      name: '', username: '', role: 'reception', pass: '',
      gymId: this.db.currentGymId() || this.auth.gymId(),
    };
    this.nErr.set('');
    this.newOpen.set(true);
  }

  /** كود قصير من معرّف الجيم — بيتحط في اسم المستخدم لو الاسم محجوز */
  private gymCode(gymId: string): string {
    const g = this.db.gyms().find((x) => x.id === gymId);
    const raw = (g?.id ?? gymId).replace(/^id-/, '').replace(/[^a-z0-9]/gi, '');
    return raw.slice(0, 6) || 'gym';
  }

  async createUser() {
    const f = this.nForm;
    if (!f.name.trim() || !f.username.trim()) { this.nErr.set('اكتب الاسم واسم المستخدم'); return; }
    if (!/^[a-zA-Z0-9._-]{3,}$/.test(f.username.trim())) { this.nErr.set('اسم المستخدم حروف إنجليزي وأرقام بس (٣ على الأقل)'); return; }
    if (f.pass.length < 6) { this.nErr.set('كلمة المرور ٦ حروف على الأقل'); return; }
    const gymId = this.auth.isOwner() ? f.gymId : this.auth.gymId();
    if (!gymId) { this.nErr.set('اختار الجيم'); return; }

    // الديمو: مفيش حسابات Firebase — المستخدم بيتضاف في الجلسة بس
    if (this.db.demo) {
      const id = 'u-demo-' + Date.now().toString(36);
      await this.db.saveGymUser(id, { name: f.name.trim(), username: f.username.trim().toLowerCase(), role: f.role, gymId });
      this.toast.show('المستخدم اتضاف في الديمو (مش حساب حقيقي)');
      this.newOpen.set(false);
      return;
    }

    this.nBusy.set(true);
    this.nErr.set('');
    let secondary: ReturnType<typeof initializeApp> | null = null;
    try {
      secondary = initializeApp(firebaseConfig, 'secondary-' + Date.now());
      const sAuth = getAuth(secondary);
      const base = f.username.trim().toLowerCase();
      let username = base;
      let cred;
      try {
        cred = await createUserWithEmailAndPassword(sAuth, base + '@ehgym.app', f.pass);
      } catch (e) {
        if ((e as { code?: string }).code !== 'auth/email-already-in-use') throw e;
        // الاسم محجوز في جيم تاني: الحساب بيبقى باسمه + كود الجيم
        username = base + '.' + this.gymCode(gymId);
        cred = await createUserWithEmailAndPassword(sAuth, username + '@ehgym.app', f.pass);
      }
      await this.db.saveGymUser(cred.user.uid, { name: f.name.trim(), username, role: f.role, gymId });
      await signOut(sAuth);
      this.toast.show(
        username === base
          ? 'تم إنشاء الحساب — المستخدم بيدخل بـ ' + username
          : 'اسم المستخدم ' + base + ' كان محجوز، فالحساب اتعمل بـ ' + username,
      );
      this.newOpen.set(false);
    } catch (e) {
      const code = (e as { code?: string })?.code ?? '';
      this.nErr.set(
        code === 'auth/email-already-in-use' ? 'اسم المستخدم ده محجوز في نفس الجيم كمان — جرّب اسم تاني'
          : code === 'auth/weak-password' ? 'كلمة المرور ضعيفة'
            : 'مش قادر أنشئ الحساب — ' + code,
      );
    } finally {
      if (secondary) { try { await deleteApp(secondary); } catch { /* ignore */ } }
      this.nBusy.set(false);
    }
  }

  async saveRecoveryEmail() {
    this.recoveryMsg.set('');
    const email = this.recoveryEmail.trim();
    if (!email.includes('@')) { this.recoveryMsg.set('اكتب الإيميل كامل'); return; }
    if (!this.recoveryPass) { this.recoveryMsg.set('اكتب كلمة المرور الحالية للتأكيد'); return; }
    const err = await this.auth.changeEmail(email, this.recoveryPass);
    this.recoveryMsg.set(err ?? 'تم — من دلوقتي تقدر تدخل وتسترجع كلمة المرور بالإيميل ده');
    if (!err) { this.recoveryPass = ''; this.recoveryEmail = ''; }
  }

  async changePass() {
    if (this.newPass.length < 6) { this.toast.show('كلمة المرور ٦ حروف على الأقل', 'err'); return; }
    if (this.newPass !== this.newPass2) { this.toast.show('كلمتين المرور مش متطابقين', 'err'); return; }
    const ok = await this.auth.changePassword(this.newPass);
    this.toast.show(ok ? 'تم تغيير كلمة المرور' : 'مش قادر أغيّرها — سجّل خروج ودخول وجرب تاني', ok ? 'ok' : 'err');
    if (ok) { this.newPass = ''; this.newPass2 = ''; }
  }

  restore(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) { return; }
    this.confirm.ask('الاسترجاع هيمسح البيانات الحالية ويحل محلها محتوى الملف. متأكد؟').then((ok) => {
      if (!ok) { input.value = ''; return; }
      file.text().then(async (txt) => {
        const done = await this.db.importBackup(txt);
        this.toast.show(done ? 'تم الاسترجاع' : 'الملف مش صالح', done ? 'ok' : 'err');
        input.value = '';
      });
    });
  }

  async wipeDemo() {
    const ok = await this.confirm.ask(
      'مسح بيانات الديمو نهائي؟\nهيتمسح: الأعضاء، الاشتراكات، المدفوعات، الحضور، المصروفات، التذكيرات، المدربين، الحصص.\nهيفضل: الحسابات والإعدادات.\nمفيش رجوع بعد المسح.',
      { title: 'مسح بيانات الديمو', okLabel: 'نعم، امسح' },
    );
    if (!ok) return;
    await this.db.wipeData();
    this.toast.show('اتمسحت البيانات — خد نسخة احتياطية لو محتاج ترجعها');
  }

  async seed() {
    const ok = await this.confirm.ask('تحميل بيانات الديمو هيمسح البيانات الحالية. متأكد؟');
    if (!ok) return;
    await this.db.seedDemo(true);
    this.s = { ...this.db.settings() };
  }
}
