import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { GymClass, Member, Trainer } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { Confirm } from '../core/confirm';
import { DAY_NAMES, fmtDate, todayISO } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-classes',
  imports: [FormsModule, Icon],
  template: `
    <div class="card">
      <div class="card-head">
        <h3>جدول الحصص الأسبوعي</h3>
        <div class="spacer"></div>
        @if (auth.canWrite()) { <button class="btn" (click)="openClass()"><app-icon name="plus" /> حصة جديدة</button> }
      </div>
      <div class="card-body">
        <div class="week">
          @for (d of days; track d.i) {
            <div class="day-col">
              <h4>{{ d.name }}</h4>
              @for (c of classesOfDay(d.i); track c.id) {
                <button class="class-chip" style="width:100%;text-align:right;cursor:pointer" (click)="viewId.set(c.id)">
                  <b>{{ c.name }}</b>
                  <small>{{ c.time }} — {{ c.duration }} د</small>
                  <small style="display:block">{{ trainerName(c.trainerId) }}</small>
                  <small style="display:block">{{ c.memberIds.length }}/{{ c.capacity }} محجوز</small>
                </button>
              } @empty {
                <div class="cell-sub" style="text-align:center;padding:14px 0">مفيش حصص</div>
              }
            </div>
          }
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>المدربين ({{ db.trainers().length }})</h3>
        <div class="spacer"></div>
        @if (auth.isAdmin()) { <button class="btn ghost" (click)="openTrainer()"><app-icon name="plus" /> مدرب جديد</button> }
      </div>
      <div class="card-body">
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">
          @for (t of db.trainers(); track t.id) {
            <div class="plan-card" style="padding:16px">
              <div style="display:flex;gap:12px;align-items:center">
                <div class="avatar">{{ t.name.replace('كابتن ', '').charAt(0) }}</div>
                <div style="flex:1">
                  <b>{{ t.name }}</b>
                  <div class="cell-sub">{{ t.specialty }}</div>
                </div>
                @if (auth.isAdmin()) {
                  <button class="icon-btn" style="width:32px;height:32px" (click)="openTrainer(t)"><app-icon name="edit" /></button>
                }
              </div>
              <div class="cell-sub" style="margin-top:10px" dir="ltr">{{ t.phone }}</div>
              <div class="cell-sub">الراتب: {{ t.salary }} ج.م — {{ classesOfTrainer(t.id) }} حصة أسبوعية</div>
              <div class="cell-sub">عمولة الحصة الشخصية: {{ t.commission || 0 }} ج.م</div>
              <div style="margin-top:8px;padding:10px;background:#f8fafc;border-radius:10px">
                <div class="cell-sub">مستحقاته الشهر ده</div>
                <b style="font-size:16px">{{ dues(t.id).total }} ج.م</b>
                <div class="cell-sub">راتب {{ t.salary }} + ({{ dues(t.id).sessions }} حصة × {{ t.commission || 0 }}) = {{ (t.salary || 0) + dues(t.id).sessions * (t.commission || 0) }} ج.م</div>
              </div>
              @if (auth.canWrite()) {
                <button class="btn sm ghost" style="margin-top:10px" (click)="openPt(t.id)">تسجيل حصة شخصية</button>
              }
            </div>
          }
        </div>
      </div>
    </div>

    @if (classOpen()) {
      <div class="overlay" (click)="classOpen.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>حصة جديدة</h3>
            <button class="icon-btn" (click)="classOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field full"><label>اسم الحصة</label><input [(ngModel)]="cForm.name" placeholder="مثال: كروس فيت" /></div>
              <div class="field">
                <label>المدرب</label>
                <select [(ngModel)]="cForm.trainerId">
                  @for (t of db.trainers(); track t.id) { <option [value]="t.id">{{ t.name }}</option> }
                </select>
              </div>
              <div class="field">
                <label>اليوم</label>
                <select [(ngModel)]="cForm.day">
                  @for (d of days; track d.i) { <option [ngValue]="d.i">{{ d.name }}</option> }
                </select>
              </div>
              <div class="field"><label>الوقت</label><input type="time" [(ngModel)]="cForm.time" /></div>
              <div class="field"><label>المدة (دقائق)</label><input type="number" [(ngModel)]="cForm.duration" min="15" /></div>
              <div class="field"><label>السعة</label><input type="number" [(ngModel)]="cForm.capacity" min="1" /></div>
            </div>
            @if (cErr()) { <div class="err-msg" style="margin-top:10px">{{ cErr() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="saveClass()">إضافة الحصة</button>
            <button class="btn ghost" (click)="classOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }

    @if (viewClass(); as c) {
      <div class="overlay" (click)="viewId.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <div style="flex:1">
              <h3>{{ c.name }}</h3>
              <div class="cell-sub">{{ days[c.day].name }} — {{ c.time }} — {{ trainerName(c.trainerId) }}</div>
            </div>
            @if (auth.canWrite()) {
              <button class="btn sm danger" (click)="removeClass(c)"><app-icon name="trash" /> حذف</button>
            }
            <button class="icon-btn" (click)="viewId.set(null)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="toolbar" style="margin-bottom:10px">
              <span class="badge" [class.green]="c.memberIds.length < c.capacity" [class.amber]="c.memberIds.length >= c.capacity">
                {{ c.memberIds.length }} / {{ c.capacity }} محجوز
              </span>
              @if (c.memberIds.length >= c.capacity) { <span class="badge red">الحصة مليانة — أي حجز جديد بيروح الانتظار</span> }
            </div>
            <div class="list">
              @for (m of enrolled(c); track m.id) {
                <div class="list-row">
                  <div class="avatar sm">{{ m.name.charAt(0) }}</div>
                  <div class="grow"><b>{{ m.name }}</b><small>{{ m.code }}</small></div>
                  @if (auth.canWrite()) {
                    <button class="btn sm ghost" (click)="cancel(c.id, m.id)">إلغاء الحجز</button>
                  }
                </div>
              } @empty { <div class="cell-sub">مفيش حد محجوز لسه</div> }
            </div>

            @if (c.waitlist?.length) {
              <h4 style="margin:16px 0 8px">قايمة الانتظار ({{ c.waitlist!.length }})</h4>
              <div class="list">
                @for (m of waiting(c); track m.id; let i = $index) {
                  <div class="list-row">
                    <div class="avatar sm" style="background:#fef3c7;color:#92400e">{{ i + 1 }}</div>
                    <div class="grow"><b>{{ m.name }}</b><small>{{ m.code }}</small></div>
                    @if (auth.canWrite()) {
                      <button class="btn sm ghost" (click)="cancel(c.id, m.id)">شيل من الانتظار</button>
                    }
                  </div>
                }
              </div>
            }

            @if (auth.canWrite()) {
              <div class="search" style="max-width:none;margin-top:14px">
                <app-icon name="search" />
                <input placeholder="أضف عضو بالاسم أو الكود" [ngModel]="enrollQ()" (ngModelChange)="enrollQ.set($event)" />
              </div>
              <div class="list" style="max-height:200px;overflow:auto">
                @for (m of enrollList(c); track m.id) {
                  <div class="list-row">
                    <div class="grow"><b>{{ m.name }}</b><small>{{ m.code }} — {{ m.phone }}</small></div>
                    <button class="btn sm" (click)="enroll(c.id, m.id)">{{ c.memberIds.length < c.capacity ? 'حجز' : 'انتظار' }}</button>
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </div>
    }

    @if (ptOpen()) {
      <div class="overlay" (click)="ptOpen.set(false)">
        <div class="modal" style="max-width:480px" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>تسجيل حصة شخصية</h3>
            <button class="icon-btn" (click)="ptOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="cell-sub" style="margin-bottom:10px">المدرب: {{ trainerName(ptTrainer()) }}</div>
            <div class="search" style="max-width:none;margin-bottom:10px">
              <app-icon name="search" />
              <input placeholder="اختار العضو" [ngModel]="ptQ()" (ngModelChange)="ptQ.set($event)" />
            </div>
            <div class="list" style="max-height:180px;overflow:auto">
              @for (m of ptList(); track m.id) {
                <div class="list-row" (click)="ptMember.set(m)" style="cursor:pointer">
                  <div class="grow"><b>{{ m.name }}</b><small>{{ m.code }}</small></div>
                  @if (ptMember()?.id === m.id) { <span class="badge green">مختار</span> }
                </div>
              } @empty { <div class="cell-sub">مفيش نتائج</div> }
            </div>
            <div class="form-grid" style="margin-top:12px">
              <div class="field"><label>عدد الحصص</label><input type="number" [(ngModel)]="ptCount" min="1" /></div>
              <div class="field"><label>التاريخ</label><input type="date" [(ngModel)]="ptDate" /></div>
              <div class="field full"><label>ملاحظة</label><input [(ngModel)]="ptNote" placeholder="مثال: باك + أرجل" /></div>
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn" [disabled]="!ptMember()" (click)="savePt()">حفظ الحصة</button>
            <button class="btn ghost" (click)="ptOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }

    @if (trainerOpen()) {
      <div class="overlay" (click)="trainerOpen.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>{{ editingTrainer() ? 'تعديل مدرب' : 'مدرب جديد' }}</h3>
            <button class="icon-btn" (click)="trainerOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field full"><label>الاسم</label><input [(ngModel)]="tForm.name" placeholder="كابتن ..." /></div>
              <div class="field"><label>الموبايل</label><input [(ngModel)]="tForm.phone" dir="ltr" /></div>
              <div class="field"><label>التخصص</label><input [(ngModel)]="tForm.specialty" placeholder="حديد / زومبا / كروس فيت" /></div>
              <div class="field"><label>الراتب (ج.م)</label><input type="number" [(ngModel)]="tForm.salary" min="0" /></div>
              <div class="field"><label>عمولة الحصة الشخصية (ج.م)</label><input type="number" [(ngModel)]="tForm.commission" min="0" /></div>
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="saveTrainer()">{{ editingTrainer() ? 'حفظ' : 'إضافة' }}</button>
            @if (editingTrainer()) {
              <button class="btn danger" (click)="removeTrainer()">حذف المدرب</button>
            }
            <button class="btn ghost" (click)="trainerOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ClassesPage {
  db = inject(Db);
  auth = inject(Auth);
  ptOpen = signal(false);
  ptTrainer = signal('');
  ptQ = signal('');
  ptMember = signal<Member | null>(null);
  ptCount = 1;
  ptDate = todayISO();
  ptNote = '';
  private toast = inject(Toast);
  private confirm = inject(Confirm);

  days = DAY_NAMES.map((name, i) => ({ i, name }));
  classOpen = signal(false);
  viewId = signal<string | null>(null);
  viewClass = computed(() => this.db.classes().find((c) => c.id === this.viewId()) ?? null);
  trainerOpen = signal(false);
  editingTrainer = signal<Trainer | null>(null);
  enrollQ = signal('');
  cErr = signal('');
  cForm = { name: '', trainerId: '', day: 0, time: '18:00', duration: 60, capacity: 15 };
  tForm = { name: '', phone: '', specialty: '', salary: 0, commission: 0 };

  classesOfDay(day: number) {
    return this.db.classes().filter((c) => c.day === day).sort((a, b) => a.time.localeCompare(b.time));
  }

  classesOfTrainer(id: string) {
    return this.db.classes().filter((c) => c.trainerId === id).length;
  }

  dues(trainerId: string) {
    return this.db.trainerDues(trainerId, todayISO().slice(0, 7));
  }

  waiting(c: GymClass): Member[] {
    return (c.waitlist ?? []).map((id) => this.db.member(id)).filter((m): m is Member => !!m);
  }

  cancel(classId: string, memberId: string) {
    const r = this.db.cancelBooking(classId, memberId);
    this.toast.show(r.message, r.ok ? 'ok' : 'err');

  }

  openPt(trainerId: string) {
    this.ptTrainer.set(trainerId);
    this.ptMember.set(null);
    this.ptQ.set('');
    this.ptCount = 1;
    this.ptDate = todayISO();
    this.ptNote = '';
    this.ptOpen.set(true);
  }

  ptList = computed(() => {
    const q = this.ptQ().trim().toLowerCase();
    return this.db.members().filter((m) => !q || m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q)).slice(0, 8);
  });

  savePt() {
    const m = this.ptMember();
    if (!m) return;
    const count = Number(this.ptCount || 0);
    if (count < 1) { this.toast.show('عدد الحصص لازم يكون ١ على الأقل', 'err'); return; }
    this.db.addPtSession({ trainerId: this.ptTrainer(), memberId: m.id, date: this.ptDate, count, note: this.ptNote || undefined });
    this.toast.show('تم تسجيل ' + count + ' حصة لـ ' + m.name);
    this.ptOpen.set(false);
  }

  trainerName(id: string) {
    return this.db.trainer(id)?.name ?? '—';
  }

  enrolled(c: GymClass) {
    return c.memberIds.map((id) => this.db.member(id)).filter((m): m is NonNullable<typeof m> => !!m);
  }

  enrollList(c: GymClass) {
    const q = this.enrollQ().trim().toLowerCase();
    return this.db.members()
      .filter((m) => !c.memberIds.includes(m.id))
      .filter((m) => !q || m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q))
      .slice(0, 6);
  }

  openClass() {
    this.cForm = { name: '', trainerId: this.db.trainers()[0]?.id ?? '', day: 0, time: '18:00', duration: 60, capacity: 15 };
    this.cErr.set('');
    this.classOpen.set(true);
  }

  saveClass() {
    if (!this.cForm.name.trim()) { this.cErr.set('اكتب اسم الحصة'); return; }
    if (!this.cForm.trainerId) { this.cErr.set('اختار المدرب'); return; }
    this.db.addClass({
      name: this.cForm.name.trim(),
      trainerId: this.cForm.trainerId,
      day: Number(this.cForm.day),
      time: this.cForm.time,
      duration: Number(this.cForm.duration),
      capacity: Number(this.cForm.capacity),
    });
    this.toast.show('تم إضافة الحصة للجدول');
    this.classOpen.set(false);
  }

  async removeClass(c: GymClass) {
    if (await this.confirm.ask('حذف حصة ' + c.name + '؟')) {
      this.db.deleteClass(c.id);
      this.viewId.set(null);
      this.toast.show('تم حذف الحصة');
    }
  }

  enroll(classId: string, memberId: string) {
    const r = this.db.book(classId, memberId);
    this.toast.show(r.message, r.ok ? 'ok' : 'err');

  }

  unenroll(classId: string, memberId: string) {
    const r = this.db.cancelBooking(classId, memberId);
    this.toast.show(r.message, r.ok ? 'ok' : 'err');

  }

  openTrainer(t: Trainer | null = null) {
    this.editingTrainer.set(t);
    this.tForm = t
      ? { name: t.name, phone: t.phone, specialty: t.specialty, salary: t.salary, commission: t.commission ?? 0 }
      : { name: '', phone: '', specialty: '', salary: 0, commission: 0 };
    this.trainerOpen.set(true);
  }

  saveTrainer() {
    if (!this.tForm.name.trim()) { this.toast.show('اكتب اسم المدرب', 'err'); return; }
    const ed = this.editingTrainer();
    const payload = { name: this.tForm.name.trim(), phone: this.tForm.phone, specialty: this.tForm.specialty, salary: Number(this.tForm.salary || 0), commission: Number(this.tForm.commission || 0) };
    if (ed) this.db.updateTrainer(ed.id, payload);
    else this.db.addTrainer(payload);
    this.toast.show(ed ? 'تم تعديل المدرب' : 'تم إضافة المدرب');
    this.trainerOpen.set(false);
  }

  async removeTrainer() {
    const t = this.editingTrainer();
    if (!t) return;
    if (this.classesOfTrainer(t.id) > 0) { this.toast.show('المدرب عليه حصص — احذفها الأول', 'err'); return; }
    if (await this.confirm.ask('حذف المدرب ' + t.name + '؟')) {
      this.db.deleteTrainer(t.id);
      this.trainerOpen.set(false);
      this.toast.show('تم حذف المدرب');
    }
  }
}
