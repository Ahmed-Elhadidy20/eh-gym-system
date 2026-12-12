import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Confirm } from '../core/confirm';
import { Payment } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { fillTemplate, fmtDate, fmtMoney, todayISO, waLink } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-debts',
  imports: [FormsModule, Icon],
  template: `
    <div class="grid kpis">
      <div class="kpi">
        <div class="kpi-icon tint-red"><app-icon name="cash" /></div>
        <div><div class="label">إجمالي الديون</div><div class="value">{{ fmt(total()) }}</div><div class="hint">ج.م — مستحقة على الأعضاء</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-amber"><app-icon name="users" /></div>
        <div><div class="label">عدد الأعضاء</div><div class="value">{{ rows().length }}</div><div class="hint">عليهم باقي</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-slate"><app-icon name="alert" /></div>
        <div><div class="label">متأخر عن الانتهاء</div><div class="value">{{ overdue().length }}</div><div class="hint">اشتراكهم خلص والفلوس لسه</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-blue"><app-icon name="phone" /></div>
        <div><div class="label">اتواصلنا معاهم</div><div class="value">{{ contacted() }}</div><div class="hint">فيهم رسالة مسجلة</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-amber"><app-icon name="alert" /></div>
        <div><div class="label">ديون +٩٠ يوم</div><div class="value">{{ fmt(aging().d90) }}</div><div class="hint">ج.م — أقدم من ٣ شهور</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>كشف الديون</h3>
        <div class="spacer"></div>
        <div class="search" style="max-width:250px">
          <app-icon name="search" />
          <input placeholder="ابحث بالاسم أو الموبايل" [ngModel]="search()" (ngModelChange)="search.set($event)" />
        </div>
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="chips">
          @for (f of filters; track f.key) {
            <button class="chip" [class.active]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }}</button>
          }
          <div class="spacer" style="flex:1"></div>
          <b>الإجمالي: {{ fmt(total()) }} ج.م</b>
        </div>

        <div class="table-wrap">
          <table>
            <thead><tr><th>العضو</th><th>الباقة</th><th>المتبقي</th><th>من إجمالي</th><th>انتهى في</th><th>متأخر</th><th></th></tr></thead>
            <tbody>
              @for (d of rows(); track d.sub.id) {
                <tr>
                  <td>
                    <div class="cell-main">{{ d.member.name }}</div>
                    <div class="cell-sub">{{ d.member.code }} — <span dir="ltr">{{ d.member.phone }}</span></div>
                  </td>
                  <td class="cell-sub">{{ d.sub.planName }}</td>
                  <td><b style="color:#b45309">{{ fmt(d.remaining) }} ج.م</b></td>
                  <td class="cell-sub">{{ fmt(d.sub.price - d.sub.discount) }} ج.م — مدفوع {{ fmt(d.sub.paid) }}</td>
                  <td class="cell-sub">{{ fmtDate(d.sub.endDate) }}</td>
                  <td>
                    @if (d.late > 0) { <span class="badge red">{{ d.late }} يوم</span> }
                    @else { <span class="badge slate">لسه مخلصش</span> }
                  </td>
                  <td>
                    <div class="row-actions">
                      <button class="btn sm" (click)="openCollect(d)"><app-icon name="cash" /> تحصيل</button>
                      <button class="btn sm ghost" (click)="remind(d)"><app-icon name="phone" /> تذكير</button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7"><div class="empty"><b>مفيش ديون</b>كل الاشتراكات متسدة</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    @if (collecting(); as c) {
      <div class="overlay" (click)="collecting.set(null)">
        <div class="modal" style="max-width:440px" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>تحصيل من {{ c.member.name }}</h3>
            <button class="icon-btn" (click)="collecting.set(null)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div style="padding:12px;background:#f8fafc;border-radius:10px;margin-bottom:14px;font-size:13.5px">
              المتبقي على العضو: <b>{{ fmt(c.remaining) }} ج.م</b><br />
              الباقة: {{ c.sub.planName }} — انتهت {{ fmtDate(c.sub.endDate) }}
            </div>
            <div class="form-grid">
              <div class="field"><label>المبلغ المحصّل (ج.م)</label><input type="number" [(ngModel)]="amount" min="1" /></div>
              <div class="field">
                <label>طريقة الدفع</label>
                <select [(ngModel)]="method">
                  <option value="cash">نقدي</option>
                  <option value="card">بطاقة</option>
                  <option value="wallet">محفظة</option>
                </select>
              </div>
            </div>
            @if (err()) { <div class="err-msg" style="margin-top:10px">{{ err() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="collect()">تأكيد التحصيل</button>
            <button class="btn ghost" (click)="collecting.set(null)">إلغاء</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class DebtsPage {
  db = inject(Db);
  private toast = inject(Toast);
  private confirm = inject(Confirm);

  fmt = fmtMoney;
  fmtDate = fmtDate;
  search = signal('');
  filter = signal<'all' | 'overdue' | 'open' | 'd30' | 'd60' | 'd90'>('all');
  collecting = signal<ReturnType<Db['debts']>[number] | null>(null);
  amount = 0;
  method: Payment['method'] = 'cash';
  err = signal('');

  filters = [
    { key: 'all' as const, label: 'الكل' },
    { key: 'overdue' as const, label: 'متأخر' },
    { key: 'open' as const, label: 'لسه مخلصش' },
    { key: 'd30' as const, label: 'متأخر +٣٠ يوم' },
    { key: 'd60' as const, label: 'متأخر +٦٠ يوم' },
    { key: 'd90' as const, label: 'متأخر +٩٠ يوم' },
  ];

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.db.debts()
      .filter((d) => !q || d.member.name.toLowerCase().includes(q) || d.member.phone.includes(q) || d.member.code.toLowerCase().includes(q))
      .filter((d) => {
        if (f === 'overdue') return d.overdue;
        if (f === 'open') return !d.overdue;
        if (f === 'd30') return d.overdue && d.late >= 30 && d.late < 60;
        if (f === 'd60') return d.overdue && d.late >= 60 && d.late < 90;
        if (f === 'd90') return d.overdue && d.late >= 90;
        return true;
      });
  });

  total = computed(() => this.rows().reduce((a, d) => a + d.remaining, 0));
  overdue = computed(() => this.rows().filter((d) => d.overdue));

  /** أعمار الديون: كام فلوس متأخرة 30 / 60 / 90+ يوم */
  aging = computed(() => {
    const out = { d30: 0, d60: 0, d90: 0 };
    for (const d of this.db.debts()) {
      if (!d.overdue) continue;
      if (d.late >= 90) out.d90 += d.remaining;
      else if (d.late >= 60) out.d60 += d.remaining;
      else if (d.late >= 30) out.d30 += d.remaining;
    }
    return out;
  });
  contacted = computed(() => this.rows().filter((d) => !!this.db.wasSent(d.member.id, 'renewal', d.sub.id)).length);

  openCollect(d: ReturnType<Db['debts']>[number]) {
    this.collecting.set(d);
    this.amount = d.remaining;
    this.method = 'cash';
    this.err.set('');
  }

  async collect() {
    const d = this.collecting();
    if (!d) return;
    const amount = Number(this.amount || 0);
    if (amount <= 0) { this.err.set('المبلغ لازم يكون أكبر من صفر'); return; }
    if (amount > d.remaining) { this.err.set('المبلغ أكبر من المتبقي (' + this.fmt(d.remaining) + ' ج.م)'); return; }
    const ok = await this.confirm.ask(
      'تحصيل ' + this.fmt(amount) + ' ج.م من ' + d.member.name + '؟\nهيتسجل في المدفوعات ويتخصم من المتبقي.',
      { title: 'تأكيد التحصيل', okLabel: 'نعم، حصّل', danger: false },
    );
    if (!ok) return;
    const prevPaid = d.sub.paid;
    this.db.collectDebt(d.sub.id, amount, this.method);
    this.toast.undo('تم تحصيل ' + this.fmt(amount) + ' ج.م من ' + d.member.name, () => this.db.undoCollect(d.sub.id, prevPaid));
    this.collecting.set(null);
  }

  remind(d: ReturnType<Db['debts']>[number]) {
    const text = fillTemplate(this.db.template('msgDebt'), {
      name: d.member.name,
      gym: this.db.settings().gymName,
      phone: this.db.settings().phone,
      code: d.member.code,
      amount: this.fmt(d.remaining),
      end: fmtDate(d.sub.endDate),
      days: String(d.late),
    });
    window.open(waLink(d.member.phone, text), '_blank');
    this.db.logReminder(d.member.id, 'renewal', d.sub.id);
    this.toast.show('تم تسجيل تذكير ' + d.member.name);
  }
}
