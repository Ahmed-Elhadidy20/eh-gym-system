import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SubActions } from '../core/actions';
import { Confirm } from '../core/confirm';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { addDays, daysLeft, fmtDate, MAX_FREEZES, todayISO } from '../core/util';
import { Icon } from './icon';

@Component({
  selector: 'app-freeze-dialog',
  imports: [FormsModule, Icon],
  template: `
    <div class="overlay" (click)="closed.emit()">
      <div class="modal" style="max-width:480px" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3>تجميد الاشتراك</h3>
          <button class="icon-btn" (click)="closed.emit()"><app-icon name="close" /></button>
        </div>
        <div class="modal-body">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
            <div class="avatar">{{ member()?.name?.charAt(0) }}</div>
            <div style="flex:1">
              <b>{{ member()?.name }}</b>
              <div class="cell-sub">{{ sub()?.planName }} — بينتهي {{ fmtDate(sub()?.endDate) }}</div>
            </div>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>مدة التجميد (أيام)</label>
              <input type="number" [ngModel]="days()" (ngModelChange)="days.set($event)" min="1" max="90" />
            </div>
            <div class="field">
              <label>النهاية بعد التجميد</label>
              <input [value]="fmtDate(newEnd())" disabled />
            </div>
            <div class="field full">
              <label>سبب التجميد</label>
              <input [ngModel]="reason()" (ngModelChange)="reason.set($event)" placeholder="مثال: سفر / إصابة / ظروف شخصية" />
            </div>
          </div>

          <div style="margin-top:14px;padding:12px;background:#f8fafc;border-radius:10px;font-size:13px;line-height:1.8">
            التجميد بيمدّ تاريخ النهاية من <b>{{ fmtDate(sub()?.endDate) }}</b> لـ <b>{{ fmtDate(newEnd()) }}</b>،
            وبيتقفل الحضور لحد {{ fmtDate(frozenUntil()) }}.<br />
            عدد مرات التجميد المسموحة: {{ MAX }} — اتجمّد قبل كده {{ sub()?.freezeCount ?? 0 }} مرة.
          </div>
          @if (error()) { <div class="err-msg" style="margin-top:10px">{{ error() }}</div> }
        </div>
        <div class="modal-foot">
          <button class="btn" (click)="save()">تجميد</button>
          <button class="btn ghost" (click)="closed.emit()">إلغاء</button>
        </div>
      </div>
    </div>
  `,
})
export class FreezeDialog {
  private db = inject(Db);
  private toast = inject(Toast);
  private confirm = inject(Confirm);
  private actions = inject(SubActions);

  subId = input.required<string>();
  closed = output<void>();
  done = output<void>();

  fmtDate = fmtDate;
  MAX = MAX_FREEZES;
  days = signal<number>(14);
  reason = signal('');
  error = signal('');

  sub = computed(() => this.db.subscriptions().find((s) => s.id === this.subId()));
  member = computed(() => (this.sub() ? this.db.member(this.sub()!.memberId) : undefined));
  frozenUntil = computed(() => addDays(todayISO(), Number(this.days() || 0)));
  newEnd = computed(() => addDays(this.sub()?.originalEnd ?? this.sub()?.endDate ?? todayISO(), Number(this.days() || 0)));

  async save() {
    const sub = this.sub();
    if (!sub) return;
    this.error.set('');
    const d = Number(this.days() || 0);
    if (!d || d < 1 || d > 90) { this.error.set('مدة التجميد لازم تكون من ١ لـ ٩٠ يوم'); return; }
    if (daysLeft(sub.endDate) < 0) {
      this.error.set('الاشتراك ده منتهي — مينفعش يتجمّد. اعمل تجديد الأول.');
      return;
    }
    const ok = await this.confirm.ask(
      'تجميد اشتراك ' + (this.member()?.name ?? '') + ' لمدة ' + d + ' يوم؟\n' +
      'النهاية هتتغير من ' + fmtDate(sub.endDate) + ' لـ ' + fmtDate(this.newEnd()) + '.\n' +
      'سبب التجميد: ' + (this.reason().trim() || 'بدون سبب مكتوب'),
      { title: 'تأكيد التجميد', okLabel: 'نعم، جمّد' },
    );
    if (!ok) return;
    const prev = this.actions.snapshot(sub);
    const r = this.db.freeze(this.subId(), d, this.reason().trim());
    if (!r.ok) { this.error.set(r.message); this.toast.show(r.message, 'err'); return; }
    this.toast.undo(r.message, () => this.db.restoreSub(this.subId(), prev));
    this.done.emit();
  }
}
