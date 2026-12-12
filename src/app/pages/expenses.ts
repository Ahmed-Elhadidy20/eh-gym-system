import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { Confirm } from '../core/confirm';
import { Expense, ExpenseCategory } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { EXPENSE_CATS, EXPENSE_LABEL, fmtDate, fmtMoney, monthLabelAr, todayISO } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-expenses',
  imports: [FormsModule, Icon],
  template: `
    <div class="grid kpis">
      <div class="kpi">
        <div class="kpi-icon tint-red"><app-icon name="cash" /></div>
        <div><div class="label">مصروف الشهر</div><div class="value">{{ fmt(monthTotal()) }}</div><div class="hint">ج.م — {{ monthName() }}</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="chart" /></div>
        <div><div class="label">إيراد الشهر</div><div class="value">{{ fmt(db.monthRevenue()) }}</div><div class="hint">ج.م — المحصّل فعليًا</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon" [class.tint-blue]="profit() >= 0" [class.tint-red]="profit() < 0"><app-icon name="cash" /></div>
        <div>
          <div class="label">صافي ربح الشهر</div>
          <div class="value">{{ fmt(profit()) }}</div>
          <div class="hint">{{ profit() >= 0 ? 'ربح بعد المصروفات' : 'خسارة — المصروفات أكبر من الإيراد' }}</div>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-slate"><app-icon name="card" /></div>
        <div><div class="label">بنود الشهر</div><div class="value">{{ rows().length }}</div><div class="hint">مصروف مسجل</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>المصروفات</h3>
        <div class="spacer"></div>
        <button class="btn ghost sm" (click)="exportCsv()">تصدير CSV</button>
        @if (auth.isAdmin()) { <button class="btn" (click)="openAdd()"><app-icon name="plus" /> مصروف جديد</button> }
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="toolbar">
          <div class="search">
            <app-icon name="search" />
            <input placeholder="ابحث في الملاحظات" [ngModel]="search()" (ngModelChange)="search.set($event); page.set(0)" />
          </div>
          <div class="chips">
            <select class="input" style="width:120px" [ngModel]="month()" (ngModelChange)="month.set($event); page.set(0)">
              <option value="">كل الشهور</option>
              @for (m of months(); track m.key) { <option [value]="m.key">{{ m.label }}</option> }
            </select>
            <button class="chip" [class.active]="cat() === 'all'" (click)="cat.set('all'); page.set(0)">الكل</button>
            @for (c of cats; track c.key) {
              <button class="chip" [class.active]="cat() === c.key" (click)="cat.set(c.key); page.set(0)">{{ c.label }}</button>
            }
          </div>
          <div class="spacer" style="flex:1"></div>
          <b>الإجمالي: {{ fmt(total()) }} ج.م</b>
        </div>

        <div class="table-wrap">
          <table>
            <thead><tr><th>البند</th><th>المبلغ</th><th>التاريخ</th><th>طريقة الدفع</th><th>ملاحظة</th><th></th></tr></thead>
            <tbody>
              @for (e of paged(); track e.id) {
                <tr>
                  <td><span class="badge slate">{{ label(e.category) }}</span></td>
                  <td><b>{{ fmt(e.amount) }} ج.م</b></td>
                  <td class="cell-sub">{{ fmtDate(e.date) }}</td>
                  <td class="cell-sub">{{ methodLabel(e.method) }}</td>
                  <td class="cell-sub">{{ e.note || '—' }}</td>
                  <td>
                    @if (auth.isAdmin()) {
                      <div class="row-actions">
                        <button class="btn sm ghost" (click)="openEdit(e)"><app-icon name="edit" /></button>
                        <button class="btn sm danger" (click)="remove(e)"><app-icon name="trash" /></button>
                      </div>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6"><div class="empty"><b>مفيش مصروفات في الفلتر ده</b>سجّل الإيجار والرواتب والكهرباء عشان صافي الربح يطلع صح</div></td></tr>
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

    @if (open()) {
      <div class="overlay" (click)="open.set(false)">
        <div class="modal" style="max-width:520px" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>{{ editing() ? 'تعديل مصروف' : 'مصروف جديد' }}</h3>
            <button class="icon-btn" (click)="open.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field">
                <label>البند</label>
                <select [(ngModel)]="form.category">
                  @for (c of cats; track c.key) { <option [value]="c.key">{{ c.label }}</option> }
                </select>
              </div>
              <div class="field"><label>المبلغ (ج.م)</label><input type="number" [(ngModel)]="form.amount" min="1" /></div>
              <div class="field"><label>التاريخ</label><input type="date" [(ngModel)]="form.date" /></div>
              <div class="field">
                <label>طريقة الدفع</label>
                <select [(ngModel)]="form.method">
                  <option value="cash">نقدي</option>
                  <option value="card">بطاقة</option>
                  <option value="wallet">محفظة</option>
                </select>
              </div>
              <div class="field full"><label>ملاحظة</label><input [(ngModel)]="form.note" placeholder="مثال: إيجار شهر ديسمبر" /></div>
            </div>
            @if (error()) { <div class="err-msg" style="margin-top:10px">{{ error() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="save()">{{ editing() ? 'حفظ التعديل' : 'إضافة' }}</button>
            <button class="btn ghost" (click)="open.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ExpensesPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);
  private confirm = inject(Confirm);

  fmt = fmtMoney;
  fmtDate = fmtDate;
  cats = EXPENSE_CATS;

  search = signal('');
  cat = signal<'all' | string>('all');
  month = signal(todayISO().slice(0, 7));
  page = signal(0);
  pageSize = 12;
  open = signal(false);
  editing = signal<Expense | null>(null);
  error = signal('');

  form: { category: ExpenseCategory; amount: number; date: string; method: 'cash' | 'card' | 'wallet'; note: string } = {
    category: 'rent', amount: 0, date: todayISO(), method: 'cash', note: '',
  };

  months = computed(() => {
    const keys = new Set<string>(this.db.expenses().map((e) => e.date.slice(0, 7)));
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return [...keys].sort().reverse().map((k) => ({ key: k, label: monthLabelAr(k) }));
  });

  monthName = computed(() => (this.month() ? monthLabelAr(this.month()) : 'كل الشهور'));

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const m = this.month();
    const c = this.cat();
    return this.db.expenses()
      .filter((e) => !m || e.date.slice(0, 7) === m)
      .filter((e) => c === 'all' || e.category === c)
      .filter((e) => !q || (e.note ?? '').toLowerCase().includes(q) || this.label(e.category).includes(q))
      .sort((a, b) => b.date.localeCompare(a.date));
  });

  pageCount = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize)));
  paged = computed(() => {
    const p = Math.min(this.page(), this.pageCount() - 1);
    return this.rows().slice(p * this.pageSize, p * this.pageSize + this.pageSize);
  });
  first = computed(() => (this.rows().length ? Math.min(this.page(), this.pageCount() - 1) * this.pageSize + 1 : 0));
  last = computed(() => Math.min(this.rows().length, (Math.min(this.page(), this.pageCount() - 1) + 1) * this.pageSize));
  total = computed(() => this.rows().reduce((a, e) => a + e.amount, 0));
  monthTotal = this.db.monthExpenses;
  profit = this.db.monthProfit;

  label(c: string) { return EXPENSE_LABEL[c] ?? c; }
  methodLabel(m?: string) { return m === 'card' ? 'بطاقة' : m === 'wallet' ? 'محفظة' : 'نقدي'; }

  openAdd() {
    this.editing.set(null);
    this.form = { category: 'rent', amount: 0, date: todayISO(), method: 'cash', note: '' };
    this.error.set('');
    this.open.set(true);
  }

  openEdit(e: Expense) {
    this.editing.set(e);
    this.form = { category: e.category, amount: e.amount, date: e.date, method: e.method ?? 'cash', note: e.note ?? '' };
    this.error.set('');
    this.open.set(true);
  }

  async save() {
    this.error.set('');
    const amount = Number(this.form.amount || 0);
    if (!amount || amount <= 0) { this.error.set('المبلغ لازم يكون أكبر من صفر'); return; }
    if (!this.form.date) { this.error.set('اختار تاريخ المصروف'); return; }
    const ed = this.editing();
    const ok = await this.confirm.ask(
      (ed ? 'تعديل مصروف ' : 'تسجيل مصروف ') + this.label(this.form.category) + ' بمبلغ ' + this.fmt(amount) + ' ج.م بتاريخ ' + this.fmtDate(this.form.date) + '؟',
      { title: 'تأكيد المصروف', okLabel: ed ? 'نعم، عدّل' : 'نعم، سجّل', danger: false },
    );
    if (!ok) return;
    const payload = {
      category: this.form.category, amount, date: this.form.date,
      method: this.form.method, note: this.form.note.trim(),
    };
    if (ed) {
      const prev = { ...ed };
      this.db.updateExpense(ed.id, payload);
      this.toast.undo('تم تعديل المصروف', () => this.db.restoreExpense(prev));
    } else {
      const created = this.db.addExpense(payload);
      this.toast.undo('تم تسجيل مصروف ' + this.fmt(amount) + ' ج.م', () => this.db.deleteExpense(created.id));
    }
    this.open.set(false);
  }

  async remove(e: Expense) {
    const ok = await this.confirm.ask(
      'حذف مصروف ' + this.label(e.category) + ' بمبلغ ' + this.fmt(e.amount) + ' ج.م؟\nتقدر ترجّعه من زرار «تراجع» بعد الحذف.',
      { title: 'حذف مصروف', okLabel: 'نعم، احذف' },
    );
    if (!ok) return;
    this.db.deleteExpense(e.id);
    this.toast.undo('تم حذف المصروف', () => this.db.restoreExpense(e));
  }

  exportCsv() {
    const rows: string[][] = [['البند', 'المبلغ', 'التاريخ', 'طريقة الدفع', 'ملاحظة']];
    for (const e of this.rows()) rows.push([this.label(e.category), String(e.amount), e.date, this.methodLabel(e.method), e.note ?? '']);
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'expenses.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    this.toast.show('تم تحميل expenses.csv');
  }
}
