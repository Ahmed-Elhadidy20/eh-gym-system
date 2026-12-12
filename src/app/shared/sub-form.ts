import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Confirm } from '../core/confirm';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { addDays, daysLeft, fmtDate, fmtMoney, subState, SUB_LABEL, todayISO } from '../core/util';
import { Icon } from './icon';

@Component({
  selector: 'app-sub-form',
  imports: [FormsModule, Icon],
  template: `
    <div class="overlay" (click)="closed.emit()">
      <div class="modal" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3>{{ subId() ? 'تجديد اشتراك' : 'اشتراك جديد' }}</h3>
          <button class="icon-btn" (click)="closed.emit()"><app-icon name="close" /></button>
        </div>
        <div class="modal-body">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
            <div class="avatar">{{ member()?.name?.charAt(0) }}</div>
            <div>
              <b>{{ member()?.name }}</b>
              <div class="cell-sub">{{ member()?.code }} — {{ member()?.phone }}</div>
            </div>
            @if (current()) {
              <div class="spacer" style="flex:1"></div>
              <div class="cell-sub">الحالي ينتهي {{ fmtDate(current()!.endDate) }}</div>
            }
          </div>

          @if (warning()) {
            <div style="display:flex;gap:10px;align-items:flex-start;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;padding:12px 14px;border-radius:12px;margin-bottom:14px;font-size:13.5px;font-weight:700">
              <app-icon name="alert" style="width:18px;height:18px;flex:0 0 18px;margin-top:2px" />
              <span>{{ warning() }}</span>
            </div>
          }

          <div class="field" style="margin-bottom:14px">
            <label>الباقة</label>
            <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px">
              @for (p of db.plans(); track p.id) {
                <button type="button" class="chip" [class.active]="planIdSel() === p.id" (click)="pickPlan(p.id)" style="text-align:right;padding:10px 12px">
                  <b style="display:block;font-size:13.5px">{{ p.name }}</b>
                  <span style="font-size:12px">{{ fmt(p.price) }} ج.م</span>
                </button>
              }
            </div>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>تاريخ البداية</label>
              <input type="date" [(ngModel)]="startDate" />
            </div>
            <div class="field">
              <label>ينتهي في</label>
              <input [value]="endDate" disabled />
            </div>
            <div class="field">
              <label>السعر (ج.م)</label>
              <input type="number" [(ngModel)]="price" min="0" />
            </div>
            <div class="field">
              <label>خصم (ج.م)</label>
              <input type="number" [(ngModel)]="discount" min="0" />
            </div>
            <div class="field">
              <label>المدفوع (ج.م)</label>
              <input type="number" [(ngModel)]="paid" min="0" />
            </div>
            <div class="field">
              <label>طريقة الدفع</label>
              <select [(ngModel)]="method">
                <option value="cash">نقدي</option>
                <option value="card">بطاقة</option>
                <option value="wallet">محفظة</option>
              </select>
            </div>
            <div class="field full">
              <label>ملاحظة (اختياري)</label>
              <input [(ngModel)]="note" placeholder="مثال: دفع باقي المبلغ الأسبوع الجاي" />
            </div>
          </div>

          <div style="margin-top:14px;padding:12px;background:#f8fafc;border-radius:10px;font-size:13.5px">
            الإجمالي بعد الخصم: <b>{{ fmt(net) }} ج.م</b>
            @if (remaining > 0) { <span class="badge amber" style="margin-right:8px">متبقي {{ fmt(remaining) }} ج.م</span> }
            @if (remaining < 0) { <span class="badge red" style="margin-right:8px">المدفوع أكبر من الإجمالي</span> }
          </div>
          @if (error()) { <div class="err-msg" style="margin-top:10px">{{ error() }}</div> }
          @if (fixStartDate()) {
            <button class="btn sm ghost" style="margin-top:8px" (click)="applyFix()">
              ابدأ من {{ fmtDate(fixStartDate()!) }} بدل كده
            </button>
          }
        </div>
        <div class="modal-foot">
          <button class="btn" (click)="save()">{{ subId() ? 'تجديد الاشتراك' : 'تسجيل الاشتراك' }}</button>
          <button class="btn ghost" (click)="closed.emit()">إلغاء</button>
        </div>
      </div>
    </div>
  `,
})
export class SubForm {
  db = inject(Db);
  private toast = inject(Toast);
  private confirm = inject(Confirm);

  memberId = input.required<string>();
  subId = input<string | null>(null);
  initialPlan = input<string | null>(null);
  closed = output<void>();
  done = output<void>();

  fmt = fmtMoney;
  fmtDate = fmtDate;

  member = computed(() => this.db.member(this.memberId()));
  current = computed(() => this.db.currentSub(this.memberId()));
  currentState = computed(() => {
    const c = this.current();
    return c ? subState(c, this.db.alertDays()) : null;
  });
  warning = computed(() => {
    const c = this.current();
    const st = this.currentState();
    if (!c || !st) return '';
    const left = daysLeft(c.endDate);
    if (st === 'expired') return 'الاشتراك الحالي منتهي من ' + Math.abs(left) + ' يوم — التجديد ده هيعمل اشتراك جديد من التاريخ اللي تحت.';
    if (st === 'finished') return 'العضو خلّص كل حصص الباقة الحالية — التجديد ده هيفتح له حصص جديدة.';
    if (st === 'frozen') return 'الاشتراك الحالي موقوف لحد ' + c.frozenUntil + ' — راجع قبل التجديد.';
    return '';
  });
  planIdSel = signal<string>('');
  startDate = '';
  price = 0;
  discount = 0;
  paid = 0;
  method: 'cash' | 'card' | 'wallet' = 'cash';
  note = '';
  error = signal('');
  fixStartDate = signal<string | null>(null);

  constructor() {
    queueMicrotask(() => this.init());
  }

  private init() {
    const plan = this.initialPlan() ? this.db.plan(this.initialPlan()!) : undefined;
    const cur = this.current();
    this.startDate = cur && daysLeft(cur.endDate) >= 0 ? addDays(cur.endDate, 1) : todayISO();
    this.pickPlan(plan?.id ?? this.db.plans()[0]?.id ?? '');
  }

  pickPlan(id: string) {
    const p = this.db.plan(id);
    if (!p) return;
    this.planIdSel.set(id);
    this.price = p.price;
    this.paid = Math.max(0, p.price - this.discount);
  }

  applyFix() {
    const d = this.fixStartDate();
    if (d) { this.startDate = d; this.fixStartDate.set(null); this.error.set(''); }
  }

  get endDate(): string {
    const p = this.db.plan(this.planIdSel());
    return p && this.startDate ? addDays(this.startDate, p.days) : '';
  }

  get net(): number {
    return Math.max(0, Number(this.price || 0) - Number(this.discount || 0));
  }

  get remaining(): number {
    return this.net - Number(this.paid || 0);
  }

  /** الاشتراك اللي بيتداخل مع الفترة المختارة، لو فيه */
  private clash() {
    if (!this.startDate) return undefined;
    return this.db.overlapFor(this.memberId(), this.startDate, this.endDate, this.subId() ?? undefined);
  }

  async save() {
    this.error.set('');
    this.fixStartDate.set(null);
    if (!this.planIdSel() || !this.startDate) {
      this.error.set('اختار الباقة وتاريخ البداية');
      return;
    }
    if (this.remaining < 0) {
      this.error.set('المدفوع أكبر من الإجمالي — راجع المبلغ');
      return;
    }
    const clash = this.clash();
    if (clash) {
      this.error.set(
        'فيه اشتراك تاني للعضو ده من ' + fmtDate(clash.startDate) + ' لـ ' + fmtDate(clash.endDate) +
        ' — مش مسموح باشتراكين متداخلين. ابدأ من ' + fmtDate(addDays(clash.endDate, 1)) + ' أو عدّل الاشتراك القديم.',
      );
      this.fixStartDate.set(addDays(clash.endDate, 1));
      return;
    }
    const summary =
      (this.subId() ? 'تجديد اشتراك ' : 'تسجيل اشتراك ') + (this.member()?.name ?? '') + '؟\n' +
      'الباقة: ' + (this.db.plan(this.planIdSel())?.name ?? '') + '\n' +
      'من ' + fmtDate(this.startDate) + ' لـ ' + fmtDate(this.endDate) + '\n' +
      'الإجمالي ' + this.fmt(this.net) + ' ج.م — المدفوع ' + this.fmt(Number(this.paid || 0)) + ' ج.م — المتبقي ' + this.fmt(Math.max(0, this.remaining)) + ' ج.م';
    const ok = await this.confirm.ask(summary, { title: 'تأكيد الاشتراك', okLabel: 'نعم، احفظ', danger: false });
    if (!ok) return;
    const input = {
      planId: this.planIdSel(),
      startDate: this.startDate,
      price: Number(this.price || 0),
      discount: Number(this.discount || 0),
      paid: Number(this.paid || 0),
      method: this.method,
      note: this.note,
    };
    if (this.subId()) this.db.renewSubscription(this.subId()!, input);
    else this.db.newSubscription({ ...input, memberId: this.memberId() });
    this.toast.show(this.subId() ? 'تم تجديد الاشتراك' : 'تم تسجيل الاشتراك');
    this.done.emit();
  }
}
