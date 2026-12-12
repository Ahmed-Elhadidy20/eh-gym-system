import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SubActions } from '../core/actions';
import { Auth } from '../core/auth';
import { Member } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { Confirm } from '../core/confirm';
import { daysLeft, fillTemplate, fmtDate, fmtMoney, fmtTime, GOALS, SUB_LABEL, subState, SubState, todayISO, waLink } from '../core/util';
import { FreezeDialog } from '../shared/freeze-dialog';
import { Icon } from '../shared/icon';
import { MemberQr } from '../shared/member-qr';
import { SubForm } from '../shared/sub-form';

type Filter = 'all' | 'active' | 'expiring' | 'expired' | 'none';

@Component({
  selector: 'app-members',
  imports: [FormsModule, Icon, SubForm, FreezeDialog, MemberQr],
  template: `
    <div class="card">
      <div class="card-head">
        <h3>الأعضاء ({{ rows().length }})</h3>
        <div class="spacer"></div>
        @if (auth.canWrite()) {
          <button class="btn ghost" (click)="openImport()">استيراد Excel</button>
          <button class="btn" (click)="openAdd()"><app-icon name="plus" /> عضو جديد</button>
        }
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="toolbar">
          <div class="search">
            <app-icon name="search" />
            <input placeholder="ابحث بالاسم أو الموبايل أو كود العضو" [ngModel]="search()" (ngModelChange)="search.set($event); page.set(0)" />
          </div>
          <div class="chips">
            @for (f of filters; track f.key) {
              <button class="chip" [class.active]="filter() === f.key" (click)="filter.set(f.key); page.set(0)">{{ f.label }}</button>
            }
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>العضو</th>
                <th>الموبايل</th>
                <th>الباقة الحالية</th>
                <th>الحالة</th>
                <th>ينتهي في</th>
                <th>آخر حضور</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (r of paged(); track r.m.id) {
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:10px">
                      @if (r.m.photo) { <img class="avatar sm" [src]="r.m.photo" alt="" /> } @else { <div class="avatar sm">{{ r.m.name.charAt(0) }}</div> }
                      <div>
                        <div class="cell-main">{{ r.m.name }}</div>
                        <div class="cell-sub">{{ r.m.code }}</div>
                      </div>
                    </div>
                  </td>
                  <td dir="ltr" style="text-align:right">{{ r.m.phone }}</td>
                  <td>{{ r.sub?.planName ?? '—' }}</td>
                  <td><span [class]="'badge ' + r.cls">{{ r.label }}</span></td>
                  <td>
                    @if (r.sub) {
                      <div>{{ fmtDate(r.sub.endDate) }}</div>
                      <div class="cell-sub">{{ r.left >= 0 ? 'باقي ' + r.left + ' يوم' : 'متأخر ' + (-r.left) + ' يوم' }}</div>
                    } @else { — }
                  </td>
                  <td class="cell-sub">{{ r.last ? fmtDate(r.last.slice(0, 10)) : '—' }}</td>
                  <td>
                    <div class="row-actions">
                      <button class="btn sm ghost" (click)="profile.set(r.m)">ملف</button>
                      @if (auth.canWrite()) {
                        <button class="btn sm" (click)="startSub(r.m.id)">{{ r.sub ? 'تجديد' : 'اشتراك' }}</button>
                        <button class="icon-btn" style="width:34px;height:34px" (click)="openEdit(r.m)" title="تعديل"><app-icon name="edit" /></button>
                      }
                      @if (auth.isAdmin()) {
                        <button class="icon-btn" style="width:34px;height:34px;color:#b91c1c" (click)="remove(r.m)" title="حذف"><app-icon name="trash" /></button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7"><div class="empty"><b>مفيش نتائج</b>جرّب بحث تاني أو أضف عضو جديد</div></td></tr>
              }
            </tbody>
          </table>
        </div>

        <div class="toolbar" style="justify-content:space-between">
          <span class="cell-sub">عرض {{ first() }}–{{ last() }} من {{ rows().length }}</span>
          <div style="display:flex;gap:6px">
            <button class="btn sm ghost" [disabled]="page() === 0" (click)="page.set(page() - 1)">السابق</button>
            <button class="btn sm ghost" [disabled]="page() >= pageCount() - 1" (click)="page.set(page() + 1)">التالي</button>
          </div>
        </div>
      </div>
    </div>

    @if (addOpen()) {
      <div class="overlay" (click)="addOpen.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>{{ editing() ? 'تعديل بيانات العضو' : 'عضو جديد' }}</h3>
            <button class="icon-btn" (click)="addOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field full">
                <label>الاسم بالكامل</label>
                <input [(ngModel)]="form.name" placeholder="مثال: محمد عبد الرحمن" />
              </div>
              <div class="field">
                <label>الموبايل</label>
                <input [(ngModel)]="form.phone" placeholder="01xxxxxxxxx" dir="ltr" />
              </div>
              <div class="field">
                <label>النوع</label>
                <select [(ngModel)]="form.gender">
                  <option value="male">ذكر</option>
                  <option value="female">أنثى</option>
                </select>
              </div>
              <div class="field">
                <label>تاريخ الميلاد (اختياري)</label>
                <input type="date" [(ngModel)]="form.birthDate" />
              </div>
              <div class="field">
                <label>الرقم القومي (اختياري)</label>
                <input [(ngModel)]="form.nationalId" dir="ltr" maxlength="14" placeholder="14 رقم" />
              </div>
              <div class="field">
                <label>الهدف التدريبي</label>
                <select [(ngModel)]="form.goal">
                  <option value="">بدون</option>
                  @for (g of goals; track g) { <option [value]="g">{{ g }}</option> }
                </select>
              </div>
              <div class="field">
                <label>اسم جهة الاتصال للطوارئ</label>
                <input [(ngModel)]="form.emergencyName" placeholder="مثال: أخوه أحمد" />
              </div>
              <div class="field">
                <label>تليفون الطوارئ</label>
                <input [(ngModel)]="form.emergencyPhone" dir="ltr" placeholder="01xxxxxxxxx" />
              </div>
              <div class="field full">
                <label>كود ترشيح (اختياري)</label>
                <input [(ngModel)]="form.referral" placeholder="كود العضو اللي رشّحه — مثال: G-0003" />
              </div>
              <div class="field full">
                <label>صورة العضو</label>
                <div style="display:flex;align-items:center;gap:12px">
                  @if (form.photo) {
                    <img [src]="form.photo" alt="" style="width:56px;height:56px;border-radius:14px;object-fit:cover;border:1px solid var(--line)" />
                  }
                  <input type="file" accept="image/*" (change)="onPhoto($event)" style="flex:1" />
                  @if (form.photo) { <button class="btn sm ghost" (click)="form.photo = ''">شيل</button> }
                </div>
              </div>
              <div class="field full">
                <label>ملاحظات</label>
                <input [(ngModel)]="form.notes" placeholder="مثال: عنده إصابة في الركبة" />
              </div>
            </div>
            @if (!editing()) {
              <p class="cell-sub" style="margin-top:10px">بعد الإضافة هيطلب منك تختار الباقة والدفعة على طول.</p>
            }
            @if (formError()) { <div class="err-msg" style="margin-top:10px">{{ formError() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="saveMember()">{{ editing() ? 'حفظ التعديل' : 'إضافة العضو' }}</button>
            <button class="btn ghost" (click)="addOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }

    @if (profile(); as m) {
      <div class="overlay" (click)="profile.set(null)">
        <div class="modal wide" (click)="$event.stopPropagation()">
          <div class="modal-head">
            @if (m.photo) { <img class="avatar" [src]="m.photo" alt="" /> } @else { <div class="avatar">{{ m.name.charAt(0) }}</div> }
            <div style="flex:1">
              <h3>{{ m.name }}</h3>
              <div class="cell-sub">{{ m.code }} — <span dir="ltr">{{ m.phone }}</span> — عضو من {{ fmtDate(m.joinDate) }}</div>
            </div>
            <span [class]="'badge ' + meta(m.id).cls">{{ meta(m.id).label }}</span>
            <button class="icon-btn" (click)="profile.set(null)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:18px">
            <div class="card" style="box-shadow:none">
              <div class="card-body" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
                @if (current(m.id); as s) {
                  <div style="flex:1;min-width:200px">
                    <div class="cell-sub">الاشتراك الحالي</div>
                    <b style="font-size:17px">{{ s.planName }}</b>
                    <div class="cell-sub">{{ fmtDate(s.startDate) }} ← {{ fmtDate(s.endDate) }} ({{ left(s.endDate) }} يوم)</div>
                    @if (s.sessionsTotal) {
                      <div class="cell-sub">الحصص: {{ s.sessionsUsed }} / {{ s.sessionsTotal }} — باقي <b>{{ s.sessionsTotal - s.sessionsUsed }}</b> حصة</div>
                    }
                  </div>
                  @if (auth.canWrite()) {
                    <button class="btn sm" (click)="startSub(m.id, s.id)"><app-icon name="refresh" /> تجديد</button>
                    <button class="btn sm ghost" (click)="qrFor.set(m.code)"><app-icon name="card" /> كارت QR</button>
                    @if (s.frozenUntil) {
                      <button class="btn sm ghost" (click)="unfreeze(s.id)">إلغاء التجميد</button>
                    } @else if (stateLabel(s) !== 'منتهي' && stateLabel(s) !== 'خلصت الحصص') {
                      <button class="btn sm ghost" (click)="freezeFor.set(s.id)"><app-icon name="freeze" /> تجميد</button>
                    }
                  }
                } @else {
                  <div style="flex:1"><div class="cell-sub">مفيش اشتراك حالي</div><b>عضو جديد</b></div>
                  @if (auth.canWrite()) { <button class="btn sm" (click)="startSub(m.id)">تسجيل اشتراك</button> }
                }
              </div>
            </div>

            <div class="card" style="box-shadow:none">
              <div class="card-body m-grid2" style="gap:14px">
                <div><div class="cell-sub">الرقم القومي</div><b dir="ltr">{{ m.nationalId || '—' }}</b></div>
                <div><div class="cell-sub">الهدف التدريبي</div><b>{{ m.goal || '—' }}</b></div>
                <div><div class="cell-sub">طوارئ: {{ m.emergencyName || '—' }}</div><b dir="ltr">{{ m.emergencyPhone || '—' }}</b></div>
                <div><div class="cell-sub">ملاحظات</div><b>{{ m.notes || '—' }}</b></div>
              </div>
            </div>

            <div class="m-grid2" style="gap:16px">
              <div>
                <h3 style="margin-bottom:8px">القياسات</h3>
                <div class="list">
                  @for (x of (m.measurements ?? []).slice(0, 4); track x.date) {
                    <div class="list-row">
                      <div class="grow">
                        <b>{{ fmtDate(x.date) }} — {{ x.weight ?? '—' }} كجم</b>
                        <small>وسط {{ x.waist ?? '—' }} · دهون {{ x.bodyFat ?? '—' }}%</small>
                      </div>
                      @if (auth.canWrite()) { <button class="btn sm ghost" (click)="removeMeasurement(m.id, x.date)">حذف</button> }
                    </div>
                  } @empty { <div class="cell-sub">مفيش قياسات مسجلة</div> }
                </div>
                @if (auth.canWrite()) {
                  <div class="form-grid" style="margin-top:10px;gap:8px">
                    <div class="field"><label>التاريخ</label><input type="date" [(ngModel)]="mDate" /></div>
                    <div class="field"><label>الوزن (كجم)</label><input type="number" [(ngModel)]="mWeight" /></div>
                    <div class="field"><label>الوسط (سم)</label><input type="number" [(ngModel)]="mWaist" /></div>
                    <div class="field"><label>الدهون (%)</label><input type="number" [(ngModel)]="mFat" /></div>
                  </div>
                  <button class="btn sm ghost" style="margin-top:8px" (click)="addMeasurement(m.id)">إضافة قياس</button>
                }
              </div>

              <div>
                <h3 style="margin-bottom:8px">البرنامج التدريبي والغذائي</h3>
                @if (m.program) {
                  <div style="padding:10px;background:#f8fafc;border-radius:10px;font-size:13px;line-height:1.8">
                    <b>{{ m.program.title }}</b>
                    <div style="white-space:pre-line">{{ m.program.training }}</div>
                    <div style="white-space:pre-line;margin-top:6px;color:#475569">{{ m.program.nutrition }}</div>
                    <div class="cell-sub">آخر تحديث {{ fmtDate(m.program.updatedAt) }}</div>
                  </div>
                } @else { <div class="cell-sub">مفيش برنامج لسه</div> }
                @if (auth.canWrite()) {
                  <div class="form-grid" style="margin-top:10px;gap:8px">
                    <div class="field full"><label>عنوان البرنامج</label><input [(ngModel)]="pTitle" placeholder="مثال: برنامج تضخيم ٤ أيام" /></div>
                    <div class="field full"><label>التمرين</label><textarea rows="2" [(ngModel)]="pTraining"></textarea></div>
                    <div class="field full"><label>التغذية</label><textarea rows="2" [(ngModel)]="pNutrition"></textarea></div>
                  </div>
                  <button class="btn sm ghost" style="margin-top:8px" (click)="saveProgram(m.id)">حفظ البرنامج</button>
                }
              </div>
            </div>

            @if (m.referredBy || m.referralCode) {
              <div class="card" style="box-shadow:none">
                <div class="card-body" style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">
                  <div style="flex:1;min-width:180px">
                    <div class="cell-sub">كود الإحالة</div>
                    <b dir="ltr">{{ m.referralCode || '—' }}</b>
                  </div>
                  <div style="flex:1;min-width:180px">
                    <div class="cell-sub">مين رشّحه</div>
                    <b>{{ m.referredBy ? db.memberName(m.referredBy) : '—' }}</b>
                  </div>
                  <div style="flex:1;min-width:140px">
                    <div class="cell-sub">أيام مجانية اتاخدت</div>
                    <b>{{ m.referralRewardDays || 0 }} يوم</b>
                  </div>
                  @if (m.referredBy && auth.canWrite()) {
                    <button class="btn sm" (click)="rewardReferral(m)">امنح المُحيل ٧ أيام</button>
                  }
                </div>
              </div>
            }

            <div>
              <h3 style="margin-bottom:8px">سجل الاشتراكات</h3>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>الباقة</th><th>من</th><th>إلى</th><th>السعر</th><th>المدفوع</th><th>الحالة</th></tr></thead>
                  <tbody>
                    @for (s of subsOf(m.id); track s.id) {
                      <tr>
                        <td class="cell-main">{{ s.planName }}</td>
                        <td>{{ fmtDate(s.startDate) }}</td>
                        <td>{{ fmtDate(s.endDate) }}</td>
                        <td>{{ fmt(s.price - s.discount) }}</td>
                        <td>{{ fmt(s.paid) }}</td>
                        <td><span [class]="'badge ' + stateCls(s)">{{ stateLabel(s) }}</span></td>
                      </tr>
                    } @empty {
                      <tr><td colspan="6" class="cell-sub">مفيش اشتراكات</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>

            <div class="m-grid2">
              <div>
                <h3 style="margin-bottom:8px">آخر المدفوعات</h3>
                <div class="list">
                  @for (p of paymentsOf(m.id).slice(0, 5); track p.id) {
                    <div class="list-row">
                      <div class="grow"><b>{{ fmt(p.amount) }} ج.م</b><small>{{ methodLabel(p.method) }} — {{ fmtDate(p.date) }}</small></div>
                    </div>
                  } @empty { <div class="cell-sub">مفيش مدفوعات</div> }
                </div>
              </div>
              <div>
                <h3 style="margin-bottom:8px">آخر الحضور</h3>
                <div class="list">
                  @for (c of checkinsOf(m.id).slice(0, 5); track c.id) {
                    <div class="list-row">
                      <div class="grow"><b>{{ fmtDate(c.at.slice(0, 10)) }}</b><small>{{ time(c.at) }}</small></div>
                    </div>
                  } @empty { <div class="cell-sub">مفيش حضور</div> }
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    }

    @if (subFor(); as s) {
      <app-sub-form [memberId]="s.memberId" [subId]="s.subId" (closed)="subFor.set(null)" (done)="subFor.set(null)" />
    }

    @if (freezeFor()) {
      <app-freeze-dialog [subId]="freezeFor()!" (closed)="freezeFor.set(null)" (done)="freezeFor.set(null)" />
    }

    @if (importOpen()) {
      <div class="overlay" (click)="importOpen.set(false)">
        <div class="modal" style="max-width:560px" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>استيراد أعضاء من Excel / CSV</h3>
            <button class="icon-btn" (click)="importOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <p class="cell-sub" style="line-height:1.9;margin-bottom:10px">
              نزّل القالب، املا البيانات، واحفظه CSV، وبعدين ارفعه هنا. الأعمدة: الاسم، الموبايل، النوع، الرقم القومي، الهدف، الباقة، المدفوع، تاريخ البداية.
              الباقة لازم تكون بنفس اسم الباقة في النظام (مثال: شهري). لو سيبتها فاضية العضو هيتضاف من غير اشتراك.
            </p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
              <button class="btn ghost sm" (click)="downloadTemplate()">تنزيل القالب</button>
              <input type="file" accept=".csv,text/csv" (change)="onImportFile($event)" />
            </div>
            @if (importRows().length) {
              <div class="cell-sub" style="margin-bottom:8px">هيتضاف {{ importRows().length }} عضو — أول ٣ صفوف:</div>
              <div class="list" style="max-height:160px;overflow:auto">
                @for (r of importRows().slice(0, 5); track r.name) {
                  <div class="list-row"><div class="grow"><b>{{ r.name }}</b><small>{{ r.phone }} — {{ r.planName || 'بدون باقة' }}</small></div></div>
                }
              </div>
            }
            @if (importErr()) { <div class="err-msg" style="margin-top:10px">{{ importErr() }}</div> }
            @if (importDone()) { <div class="cell-sub" style="margin-top:10px">{{ importDone() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" [disabled]="!importRows().length" (click)="runImport()">استورد</button>
            <button class="btn ghost" (click)="importOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }

    @if (qrFor()) {
      <div class="overlay" style="z-index:250" (click)="qrFor.set(null)">
        <div class="modal" style="max-width:360px" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>كارت العضو</h3>
            <button class="icon-btn" (click)="qrFor.set(null)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body" style="text-align:center">
            <app-member-qr [code]="qrFor()!" />
            <b style="display:block;margin-top:10px;font-size:16px">{{ qrName() }}</b>
            <div class="cell-sub">{{ qrFor() }} — امسح الكود بكاميرا الموبايل عشان تسجّل الحضور</div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="printCard()">طباعة</button>
            <button class="btn green" (click)="sendCard()">ابعت واتساب</button>
            <button class="btn ghost" (click)="qrFor.set(null)">إغلاق</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class MembersPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);
  private confirm = inject(Confirm);
  private actions = inject(SubActions);

  fmt = fmtMoney;
  fmtDate = fmtDate;
  time = fmtTime;
  left = daysLeft;

  goals = GOALS;
  search = signal('');
  filter = signal<Filter>('all');
  page = signal(0);
  pageSize = 12;
  addOpen = signal(false);
  freezeFor = signal<string | null>(null);
  qrFor = signal<string | null>(null);
  importOpen = signal(false);
  importRows = signal<{ name: string; phone: string; gender: 'male' | 'female'; nationalId?: string; goal?: string; planName?: string; paid?: number; start?: string }[]>([]);
  importErr = signal('');
  importDone = signal('');

  // قياسات وبرنامج
  mDate = todayISO();
  mWeight = 0;
  mWaist = 0;
  mFat = 0;
  pTitle = '';
  pTraining = '';
  pNutrition = '';
  editing = signal<Member | null>(null);
  profile = signal<Member | null>(null);
  subFor = signal<{ memberId: string; subId: string | null } | null>(null);
  formError = signal('');
  form: {
    name: string; phone: string; gender: 'male' | 'female'; birthDate: string; notes: string;
    nationalId: string; goal: string; emergencyName: string; emergencyPhone: string; photo: string; referral: string;
  } = {
    name: '', phone: '', gender: 'male', birthDate: '', notes: '',
    nationalId: '', goal: '', emergencyName: '', emergencyPhone: '', photo: '', referral: '',
  };

  filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'active', label: 'نشط' },
    { key: 'expiring', label: 'قرب ينتهي' },
    { key: 'expired', label: 'منتهي' },
    { key: 'none', label: 'بدون اشتراك' },
  ];

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.db.members()
      .filter((m) => !q || m.name.toLowerCase().includes(q) || m.phone.includes(q) || m.code.toLowerCase().includes(q))
      .map((m) => {
        const st = this.db.statusOf(m.id);
        const last = this.db.checkinsOf(m.id)[0]?.at;
        return { m, sub: st.sub, left: st.left, last, ...this.metaOf(st.state) };
      })
      .filter((r) => {
        if (f === 'all') return true;
        if (f === 'active') return r.metaKey === 'active' || r.metaKey === 'expiring';
        return r.metaKey === f;
      });
  });

  pageCount = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize)));
  paged = computed(() => {
    const p = Math.min(this.page(), this.pageCount() - 1);
    return this.rows().slice(p * this.pageSize, p * this.pageSize + this.pageSize);
  });
  first = computed(() => (this.rows().length ? Math.min(this.page(), this.pageCount() - 1) * this.pageSize + 1 : 0));
  last = computed(() => Math.min(this.rows().length, (Math.min(this.page(), this.pageCount() - 1) + 1) * this.pageSize));

  private metaOf(state: SubState | 'none'): { label: string; cls: string; metaKey: string } {
    const cls: Record<string, string> = { active: 'green', expiring: 'amber', frozen: 'blue', expired: 'red', finished: 'slate', upcoming: 'slate', none: 'slate' };
    const label = state === 'none' ? 'بدون اشتراك' : SUB_LABEL[state];
    return { label, cls: cls[state], metaKey: state };
  }

  meta(memberId: string) {
    return this.metaOf(this.db.statusOf(memberId).state);
  }

  stateLabel(s: { endDate: string; frozenUntil?: string; sessionsTotal?: number; sessionsUsed: number }) {
    return SUB_LABEL[subState(s as never, this.db.alertDays())];
  }

  stateCls(s: { endDate: string; frozenUntil?: string; sessionsTotal?: number; sessionsUsed: number }) {
    const st = subState(s as never, this.db.alertDays());
    return { active: 'green', expiring: 'amber', frozen: 'blue', expired: 'red', finished: 'slate', upcoming: 'slate' }[st];
  }

  methodLabel(m: string) {
    return m === 'cash' ? 'نقدي' : m === 'card' ? 'بطاقة' : 'محفظة';
  }

  current(id: string) { return this.db.currentSub(id); }
  subsOf(id: string) { return this.db.subsOf(id); }
  paymentsOf(id: string) { return this.db.paymentsOf(id); }
  checkinsOf(id: string) { return this.db.checkinsOf(id); }

  openAdd() {
    this.editing.set(null);
    this.form = { name: '', phone: '', gender: 'male', birthDate: '', notes: '', nationalId: '', goal: '', emergencyName: '', emergencyPhone: '', photo: '', referral: '' };
    this.formError.set('');
    this.addOpen.set(true);
  }

  openEdit(m: Member) {
    this.editing.set(m);
    this.form = {
      name: m.name, phone: m.phone, gender: m.gender, birthDate: m.birthDate ?? '', notes: m.notes ?? '',
      nationalId: m.nationalId ?? '', goal: m.goal ?? '', emergencyName: m.emergencyName ?? '',
      emergencyPhone: m.emergencyPhone ?? '', photo: m.photo ?? '', referral: '',
    };
    this.formError.set('');
    this.addOpen.set(true);
  }

  /** تصغير الصورة قبل التخزين (Firestore مستند أقصى 1MB) */
  onPhoto(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = String(reader.result || '');
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = () => reject(new Error('image'));
          i.src = raw;
        });
        const max = 240;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        const out = c.toDataURL('image/jpeg', 0.8);
        this.form.photo = out.startsWith('data:image') ? out : raw;
      } catch {
        // لو التصغير فشل، نخزّن الأصل لو حجمه معقول
        this.form.photo = raw.length < 200000 ? raw : '';
      }
      if (!this.form.photo) this.toast.show('الصورة كبيرة — جرّب صورة أصغر', 'err');
    };
    reader.readAsDataURL(file);
  }

  saveMember() {
    if (!this.form.name.trim()) { this.formError.set('اكتب اسم العضو'); return; }
    if (!/^01\d{9}$/.test(this.form.phone.trim())) { this.formError.set('رقم الموبايل لازم يبقى ١١ رقم ويبدأ بـ 01'); return; }
    if (this.form.nationalId && !/^\d{14}$/.test(this.form.nationalId)) { this.formError.set('الرقم القومي لازم ١٤ رقم'); return; }
    const extra = {
      birthDate: this.form.birthDate || undefined,
      notes: this.form.notes || undefined,
      nationalId: this.form.nationalId || undefined,
      goal: this.form.goal || undefined,
      emergencyName: this.form.emergencyName || undefined,
      emergencyPhone: this.form.emergencyPhone || undefined,
      photo: this.form.photo || undefined,
    };
    const ed = this.editing();
    if (ed) {
      this.db.updateMember(ed.id, { name: this.form.name, phone: this.form.phone, gender: this.form.gender, ...extra });
      this.toast.show('تم حفظ بيانات العضو');
      this.addOpen.set(false);
    } else {
      const created = this.db.addMember({ name: this.form.name, phone: this.form.phone, gender: this.form.gender, ...extra });
      const ref = this.form.referral.trim().toUpperCase();
      if (ref) {
        const referrer = this.db.members().find((x) => x.code.toUpperCase() === ref);
        if (referrer) this.db.updateMember(created.id, { referredBy: referrer.id });
        else this.toast.show('كود الترشيح ' + ref + ' مش موجود — العضو اتضاف من غير إحالة', 'err');
      }
      this.toast.show('تم إضافة ' + created.name + ' بكود ' + created.code + ' — اختار الباقة والدفعة');
      this.addOpen.set(false);
      // اختيار الباقة والدفعة على طول بعد الإضافة
      setTimeout(() => this.subFor.set({ memberId: created.id, subId: null }), 350);
    }
  }

  async remove(m: Member) {
    const ok = await this.confirm.ask(
      'حذف ' + m.name + ' وكل اشتراكاته ومدفوعاته وحضوره؟\nهينزل من القوائم، وتقدر ترجّعه بزر «تراجع» بعد الحذف.',
    );
    if (!ok) return;
    const snap = this.db.memberSnapshot(m.id);
    await this.db.deleteMember(m.id);
    if (this.profile()?.id === m.id) this.profile.set(null);
    this.toast.undo('تم حذف ' + m.name, () => this.db.restoreMember(snap));
  }

  startSub(memberId: string, subId: string | null = null) {
    this.subFor.set({ memberId, subId });
  }

  qrName = computed(() => {
    const code = this.qrFor();
    return this.db.members().find((m) => m.code === code)?.name ?? '';
  });

  printCard() { window.print(); }

  sendCard() {
    const code = this.qrFor();
    if (!code) return;
    const m = this.db.members().find((x) => x.code === code);
    if (!m) return;
    const link = location.origin + '/checkin?code=' + encodeURIComponent(m.code);
    const text = fillTemplate(this.db.template('msgCard'), {
      name: m.name, gym: this.db.settings().gymName, code: m.code, link,
      phone: this.db.settings().phone,
    });
    window.open(waLink(m.phone, text), '_blank');
    this.toast.show('اتفتح واتساب بكارت ' + m.name);
  }

  addMeasurement(memberId: string) {
    if (!this.mWeight && !this.mWaist && !this.mFat) { this.toast.show('اكتب قياس واحد على الأقل', 'err'); return; }
    this.db.addMeasurement(memberId, {
      date: this.mDate, weight: Number(this.mWeight) || undefined,
      waist: Number(this.mWaist) || undefined, bodyFat: Number(this.mFat) || undefined,
    });
    this.toast.show('تم حفظ القياس');
    this.mWeight = 0; this.mWaist = 0; this.mFat = 0;
  }

  removeMeasurement(memberId: string, date: string) {
    this.db.removeMeasurement(memberId, date);
    this.toast.show('اتشال القياس');
  }

  saveProgram(memberId: string) {
    if (!this.pTitle.trim()) { this.toast.show('اكتب عنوان البرنامج', 'err'); return; }
    this.db.saveProgram(memberId, {
      title: this.pTitle.trim(), training: this.pTraining, nutrition: this.pNutrition,
      updatedAt: todayISO(), by: this.auth.user()?.name ?? '',
    });
    this.toast.show('تم حفظ البرنامج');
  }

  async rewardReferral(m: Member) {
    if (!m.referredBy) return;
    const ok = await this.confirm.ask(
      'منح ٧ أيام مجانية لـ ' + this.db.memberName(m.referredBy) + ' (اللي رشّح ' + m.name + ')؟\nهتتضاف على نهاية اشتراكه.',
      { title: 'مكافأة إحالة', okLabel: 'نعم، امنح', danger: false },
    );
    if (!ok) return;
    const sub = this.db.currentSub(m.referredBy);
    const prevEnd = sub?.endDate ?? '';
    const r = this.db.rewardReferral(m.referredBy, 7);
    if (!r.ok) { this.toast.show(r.message, 'err'); return; }
    this.toast.undo(r.message, () => { if (sub) this.db.undoReferral(m.referredBy!, sub.id, prevEnd, 7); });
  }

  openImport() {
    this.importOpen.set(true);
    this.importRows.set([]);
    this.importErr.set('');
    this.importDone.set('');
  }

  downloadTemplate() {
    const rows = [
      ['الاسم', 'الموبايل', 'النوع', 'الرقم القومي', 'الهدف', 'الباقة', 'المدفوع', 'تاريخ البداية'],
      ['محمد أحمد', '01012345678', 'ذكر', '29901010101234', 'تخسيس', 'شهري', '700', todayISO()],
      ['سارة علي', '01198765432', 'أنثى', '', 'لياقة عامة', '٣ شهور', '1800', todayISO()],
    ];
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'members-template.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  onImportFile(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        this.importRows.set(this.parseCsv(String(reader.result || '')));
        this.importErr.set('');
      } catch {
        this.importErr.set('مش قادرين نقرا الملف — لازم يكون CSV');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  private parseCsv(text: string) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) throw new Error('empty');
    const cells = (line: string) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)?.map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()) ?? [];
    const head = cells(lines[0]);
    const idx = (names: string[]) => head.findIndex((h) => names.some((n) => h.includes(n)));
    const iName = idx(['الاسم', 'name']);
    const iPhone = idx(['الموبايل', 'phone', 'تليفون']);
    const iGender = idx(['النوع', 'gender']);
    const iNid = idx(['القومي', 'national']);
    const iGoal = idx(['الهدف', 'goal']);
    const iPlan = idx(['الباقة', 'plan']);
    const iPaid = idx(['المدفوع', 'paid']);
    const iStart = idx(['البداية', 'start']);
    const out: { name: string; phone: string; gender: 'male' | 'female'; nationalId?: string; goal?: string; planName?: string; paid?: number; start?: string }[] = [];
    for (const line of lines.slice(1)) {
      const c = cells(line);
      const name = (c[iName] ?? '').trim();
      const phone = (c[iPhone] ?? '').trim();
      if (!name || !/^01\d{9}$/.test(phone)) continue;
      const g = (c[iGender] ?? '').trim();
      out.push({
        name, phone,
        gender: g.includes('أنث') || g.toLowerCase() === 'female' ? 'female' : 'male',
        nationalId: (c[iNid] ?? '').trim() || undefined,
        goal: (c[iGoal] ?? '').trim() || undefined,
        planName: (c[iPlan] ?? '').trim() || undefined,
        paid: Number((c[iPaid] ?? '').replace(/[^\d.]/g, '')) || undefined,
        start: (c[iStart] ?? '').trim() || undefined,
      });
    }
    return out;
  }

  async runImport() {
    const rows = this.importRows();
    if (!rows.length) return;
    const ok = await this.confirm.ask(
      'إضافة ' + rows.length + ' عضو من الملف؟\nهيتضافوا للنظام، واللي مكتوب له باقة هيتعمل له اشتراك بنفس السعر المدفوع.',
      { title: 'تأكيد الاستيراد', okLabel: 'نعم، استورد', danger: false },
    );
    if (!ok) return;
    let members = 0;
    let subs = 0;
    for (const r of rows) {
      const created = this.db.addMember({
        name: r.name, phone: r.phone, gender: r.gender,
        nationalId: r.nationalId, goal: r.goal,
      });
      members++;
      const plan = this.db.plans().find((p) => p.name.trim() === (r.planName ?? '').trim());
      if (plan) {
        const start = r.start || todayISO();
        this.db.newSubscription({
          memberId: created.id, planId: plan.id, startDate: start,
          price: plan.price, discount: 0, paid: Math.min(plan.price, r.paid ?? plan.price), method: 'cash',
          note: 'استيراد من ملف',
        });
        subs++;
      }
    }
    this.importDone.set('تمت إضافة ' + members + ' عضو و' + subs + ' اشتراك');
    this.toast.show('تم استيراد ' + members + ' عضو');
    this.importRows.set([]);
  }

  freeze(subId: string) { this.freezeFor.set(subId); }

  unfreeze(subId: string) { void this.actions.unfreeze(subId); }

}
