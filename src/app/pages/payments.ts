import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { Confirm } from '../core/confirm';
import { Payment } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { fmtDate, fmtMoney, MONTHS_AR, todayISO, waLink } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-payments',
  imports: [FormsModule, Icon],
  template: `
    <div class="grid kpis" style="grid-template-columns:repeat(3,1fr)">
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="cash" /></div>
        <div><div class="label">تحصيل النهاردة</div><div class="value">{{ fmt(todayTotal()) }}</div><div class="hint">ج.م</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-orange"><app-icon name="chart" /></div>
        <div><div class="label">تحصيل الشهر</div><div class="value">{{ fmt(monthTotal()) }}</div><div class="hint">ج.م</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-blue"><app-icon name="card" /></div>
        <div><div class="label">عدد العمليات</div><div class="value">{{ rows().length }}</div><div class="hint">في الفلتر الحالي</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>المدفوعات</h3>
        <div class="spacer"></div>
        @if (auth.canWrite()) { <button class="btn" (click)="openPay()"><app-icon name="plus" /> تسجيل دفعة</button> }
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="toolbar">
          <div class="search">
            <app-icon name="search" />
            <input placeholder="ابحث باسم العضو" [ngModel]="search()" (ngModelChange)="search.set($event); page.set(0)" />
          </div>
          <select class="input" style="width:130px" [ngModel]="monthNum()" (ngModelChange)="monthNum.set($event); page.set(0)">
            <option value="">كل الشهور</option>
            @for (m of monthOpts; track m.value) { <option [value]="m.value">{{ m.label }}</option> }
          </select>
          <select class="input" style="width:100px" [ngModel]="yearSel()" (ngModelChange)="yearSel.set($event); page.set(0)">
            @for (y of years; track y) { <option [value]="y">{{ y }}</option> }
          </select>
          <div class="chips">
            @for (m of methods; track m.key) {
              <button class="chip" [class.active]="method() === m.key" (click)="method.set(m.key); page.set(0)">{{ m.label }}</button>
            }
          </div>
          <div class="spacer" style="flex:1"></div>
          <b>الإجمالي: {{ fmt(total()) }} ج.م</b>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>العضو</th><th>المبلغ</th><th>الطريقة</th><th>التاريخ</th><th>الباقة</th><th>ملاحظة</th></tr></thead>
            <tbody>
              @for (p of paged(); track p.id) {
                <tr>
                  <td>
                    <div class="cell-main">{{ nameOf(p.memberId) }}</div>
                    <div class="cell-sub">{{ codeOf(p.memberId) }}</div>
                  </td>
                  <td><b>{{ fmt(p.amount) }} ج.م</b></td>
                  <td><span [class]="'badge ' + p.method === 'cash' ? 'green' : p.method === 'card' ? 'blue' : 'orange'">{{ methodLabel(p.method) }}</span></td>
                  <td class="cell-sub">{{ fmtDate(p.date) }}</td>
                  <td class="cell-sub">{{ planOf(p.subscriptionId) }}</td>
                  <td class="cell-sub">{{ p.note || '—' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="6"><div class="empty"><b>مفيش مدفوعات في الفلتر ده</b></div></td></tr>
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

    @if (payOpen()) {
      <div class="overlay" (click)="payOpen.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>تسجيل دفعة</h3>
            <button class="icon-btn" (click)="payOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            @if (!picked()) {
              <div class="search" style="max-width:none;margin-bottom:12px">
                <app-icon name="search" />
                <input placeholder="اختار العضو بالاسم أو الموبايل" [ngModel]="pickQ()" (ngModelChange)="pickQ.set($event)" />
              </div>
              <div class="list" style="max-height:300px;overflow:auto">
                @for (m of pickList(); track m.id) {
                  <button class="list-row" style="background:none;border:0;width:100%;cursor:pointer;text-align:right" (click)="picked.set(m)">
                    <div class="avatar sm">{{ m.name.charAt(0) }}</div>
                    <div class="grow"><b>{{ m.name }}</b><small>{{ m.code }} — {{ m.phone }}</small></div>
                  </button>
                }
              </div>
            } @else {
              <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
                <div class="avatar">{{ picked()!.name.charAt(0) }}</div>
                <div style="flex:1"><b>{{ picked()!.name }}</b><div class="cell-sub">{{ picked()!.code }}</div></div>
                <button class="link-btn" (click)="picked.set(null)">تغيير</button>
              </div>
              <div class="note" style="margin-bottom:14px" [style.background]="balance() > 0 ? '#fff7ed' : '#f0fdf4'">
                @if (balance() > 0) {
                  <b>الرصيد المستحق على العضو: {{ fmt(balance()) }} ج.م</b>
                  <div class="cell-sub" style="margin-top:4px">أقدم اشتراك عليه باقي: {{ oldestDebtLabel() }}</div>
                } @else {
                  <b>مفيش مستحقات على العضو</b>
                  <div class="cell-sub" style="margin-top:4px">أي مبلغ هيتسجل دفعة مقدمة</div>
                }
              </div>
              <div class="form-grid">
                <div class="field"><label>المبلغ (ج.م)</label><input type="number" [(ngModel)]="amount" min="1" /></div>
                <div class="field">
                  <label>الطريقة</label>
                  <select [(ngModel)]="methodSel">
                    <option value="cash">نقدي</option>
                    <option value="card">بطاقة</option>
                    <option value="wallet">محفظة</option>
                  </select>
                </div>
                <div class="field"><label>التاريخ</label><input type="date" [(ngModel)]="payDate" /></div>
                <div class="field"><label>ملاحظة</label><input [(ngModel)]="note" placeholder="مثال: باقي اشتراك" /></div>
              </div>
              <label style="display:flex;align-items:center;gap:8px;margin-top:14px;cursor:pointer">
                <input type="checkbox" [ngModel]="split()" (ngModelChange)="split.set($event)" style="width:16px;height:16px" />
                <span>دفع مقسم على طريقتين (مثال: جزء نقدي وجزء بطاقة)</span>
              </label>
              @if (split()) {
                <div class="form-grid" style="margin-top:12px">
                  <div class="field"><label>الجزء التاني (ج.م)</label><input type="number" [(ngModel)]="amount2" min="1" /></div>
                  <div class="field">
                    <label>طريقة الجزء التاني</label>
                    <select [(ngModel)]="methodSel2">
                      <option value="cash">نقدي</option>
                      <option value="card">بطاقة</option>
                      <option value="wallet">محفظة</option>
                    </select>
                  </div>
                </div>
                <div class="cell-sub" style="margin-top:8px">إجمالي الدفعة: <b>{{ fmt(totalPay()) }} ج.م</b></div>
              }
            }
          </div>
          <div class="modal-foot">
            <button class="btn" [disabled]="!picked()" (click)="save()">حفظ الدفعة</button>
            <button class="btn ghost" (click)="payOpen.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }

    @if (receipt()) {
      <div class="overlay" (click)="closeReceipt()">
        <div class="modal" style="max-width:460px" (click)="$event.stopPropagation()">
          <div class="modal-head no-print">
            <h3>إيصال الدفعة</h3>
            <button class="icon-btn" (click)="closeReceipt()"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="print-head"><b>{{ db.settings().gymName }}</b></div>
            <div style="text-align:center;margin-bottom:12px">
              <div style="font-weight:800;font-size:16px">إيصال استلام نقدية</div>
              <div class="cell-sub">{{ fmtDate(receipt()!.date) }} — رقم {{ receipt()!.no }}</div>
            </div>
            <table style="width:100%">
              <tbody>
                <tr><td class="cell-sub">العضو</td><td><b>{{ receipt()!.member }}</b> ({{ receipt()!.code }})</td></tr>
                @for (l of receipt()!.lines; track $index) {
                  <tr><td class="cell-sub">{{ l.label }}</td><td><b>{{ fmt(l.amount) }} ج.م</b></td></tr>
                }
                <tr><td class="cell-sub">الإجمالي</td><td><b>{{ fmt(receipt()!.total) }} ج.م</b></td></tr>
                <tr><td class="cell-sub">المتبقي على العضو</td><td><b>{{ fmt(receipt()!.left) }} ج.م</b></td></tr>
              </tbody>
            </table>
          </div>
          <div class="modal-foot no-print">
            <button class="btn ghost" (click)="print()"><app-icon name="print" /> طباعة</button>
            <button class="btn" (click)="sendReceipt()">إرسال واتساب</button>
            <button class="btn ghost" (click)="closeReceipt()">تم</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class PaymentsPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);
  private confirm = inject(Confirm);

  fmt = fmtMoney;
  fmtDate = fmtDate;
  todayISO = todayISO();

  search = signal('');
  page = signal(0);
  pageSize = 15;
  monthNum = signal(todayISO().slice(5, 7));
  yearSel = signal(todayISO().slice(0, 4));
  monthKey = computed(() => (this.monthNum() ? this.yearSel() + '-' + this.monthNum() : ''));
  monthOpts = MONTHS_AR.map((label, i) => ({ value: String(i + 1).padStart(2, '0'), label }));
  years = (() => {
    const y = new Date().getFullYear();
    return [String(y), String(y - 1), String(y - 2)];
  })();
  method = signal<'all' | Payment['method']>('all');
  payOpen = signal(false);
  picked = signal<{ id: string; name: string; code: string } | null>(null);
  pickQ = signal('');
  amount = 0;
  amount2 = 0;
  split = signal(false);
  methodSel: Payment['method'] = 'cash';
  methodSel2: Payment['method'] = 'card';
  receipt = signal<null | { no: string; date: string; member: string; code: string; phone: string; lines: { label: string; amount: number }[]; total: number; left: number }>(null);
  payDate = todayISO();
  note = '';

  methods: { key: 'all' | Payment['method']; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'cash', label: 'نقدي' },
    { key: 'card', label: 'بطاقة' },
    { key: 'wallet', label: 'محفظة' },
  ];

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const m = this.monthKey();
    const meth = this.method();
    return this.db.payments()
      .filter((p) => (!m || p.date.slice(0, 7) === m))
      .filter((p) => meth === 'all' || p.method === meth)
      .filter((p) => !q || this.nameOf(p.memberId).toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  });

  pageCount = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize)));
  paged = computed(() => {
    const p = Math.min(this.page(), this.pageCount() - 1);
    return this.rows().slice(p * this.pageSize, p * this.pageSize + this.pageSize);
  });
  first = computed(() => (this.rows().length ? Math.min(this.page(), this.pageCount() - 1) * this.pageSize + 1 : 0));
  last = computed(() => Math.min(this.rows().length, (Math.min(this.page(), this.pageCount() - 1) + 1) * this.pageSize));

  total = computed(() => this.rows().reduce((a, p) => a + p.amount, 0));
  todayTotal = computed(() => this.db.todayRevenue());
  monthTotal = computed(() => this.db.monthRevenue());

  pickList = computed(() => {
    const q = this.pickQ().trim().toLowerCase();
    return this.db.members().filter((m) => !q || m.name.toLowerCase().includes(q) || m.phone.includes(q) || m.code.toLowerCase().includes(q)).slice(0, 8);
  });

  balance = computed(() => {
    const m = this.picked();
    if (!m) return 0;
    return this.db.debts().filter((d) => d.member.id === m.id).reduce((a, d) => a + d.remaining, 0);
  });

  oldestDebtLabel = computed(() => {
    const m = this.picked();
    const d = m ? this.db.debts().filter((x) => x.member.id === m.id).sort((a, b) => a.sub.startDate.localeCompare(b.sub.startDate))[0] : null;
    if (!d) return '—';
    return d.sub.planName + ' — باقي ' + this.fmt(d.remaining) + ' ج.م (من ' + this.fmtDate(d.sub.startDate) + ')';
  });

  totalPay = computed(() => (Number(this.amount) || 0) + (this.split() ? Number(this.amount2) || 0 : 0));

  nameOf(id: string) { return this.db.memberName(id); }
  codeOf(id: string) { return this.db.member(id)?.code ?? '—'; }
  planOf(subId?: string) { return this.db.subscriptions().find((s) => s.id === subId)?.planName ?? '—'; }

  methodLabel(m: string) { return m === 'cash' ? 'نقدي' : m === 'card' ? 'بطاقة' : 'محفظة'; }

  openPay() {
    this.picked.set(null);
    this.pickQ.set('');
    this.amount = 0;
    this.methodSel = 'cash';
    this.payDate = todayISO();
    this.note = '';
    this.payOpen.set(true);
  }

  async save() {
    const m = this.picked();
    if (!m) { this.toast.show('اختار العضو الأول', 'err'); return; }
    const a1 = Number(this.amount) || 0;
    const a2 = this.split() ? Number(this.amount2) || 0 : 0;
    if (a1 <= 0 && a2 <= 0) { this.toast.show('المبلغ لازم يكون أكبر من صفر', 'err'); return; }
    if (this.split() && (a1 <= 0 || a2 <= 0)) { this.toast.show('في الدفع المقسم لازم المبلغين أكبر من صفر', 'err'); return; }
    if (!this.payDate) { this.toast.show('اختار تاريخ الدفعة', 'err'); return; }
    const total = a1 + a2;
    const lines = [{ label: this.methodLabel(this.methodSel), amount: a1 }];
    if (a2 > 0) lines.push({ label: this.methodLabel(this.methodSel2), amount: a2 });
    const ok = await this.confirm.ask(
      'تسجيل دفعة ' + this.fmt(total) + ' ج.م لـ ' + m.name + ' (' + lines.map((l) => l.label + ' ' + this.fmt(l.amount)).join(' + ') + ') بتاريخ ' + this.fmtDate(this.payDate) + '؟',
      { title: 'تأكيد الدفعة', okLabel: 'نعم، سجّل', danger: false },
    );
    if (!ok) return;
    const before = this.balance();
    const parts = [{ amount: a1, method: this.methodSel }];
    if (a2 > 0) parts.push({ amount: a2, method: this.methodSel2 });
    this.db.payMember({ memberId: m.id, parts, date: this.payDate, note: this.note || undefined });
    const full = this.db.members().find((x) => x.id === m.id);
    this.receipt.set({
      no: 'R-' + Date.now().toString().slice(-6), date: this.payDate, member: m.name, code: m.code,
      phone: full?.phone ?? '', lines, total, left: Math.max(0, before - total),
    });
    this.payOpen.set(false);
    this.toast.show('تم تسجيل دفعة ' + this.fmt(total) + ' ج.م');
  }

  closeReceipt() { this.receipt.set(null); }

  /**
   * طباعة الإيصال على طابعة حرارية 80 مم: بنحقن قاعدة @page وقت الطباعة بس،
   * وبعدها بنشيلها عشان تقارير A4 ماتتأثرش.
   */
  print() {
    const style = document.createElement('style');
    style.id = 'eh-receipt-page';
    style.textContent = '@page { size: 80mm auto; margin: 3mm; }';
    document.head.appendChild(style);
    window.print();
    setTimeout(() => document.getElementById('eh-receipt-page')?.remove(), 1500);
  }

  sendReceipt() {
    const r = this.receipt();
    if (!r) return;
    const txt = 'إيصال دفع من ' + this.db.settings().gymName + '\n' +
      r.member + ' (' + r.code + ')\n' + this.fmtDate(r.date) + '\n' +
      r.lines.map((l) => l.label + ': ' + this.fmt(l.amount) + ' ج.م').join('\n') + '\n' +
      'الإجمالي: ' + this.fmt(r.total) + ' ج.م\nالمتبقي: ' + this.fmt(r.left) + ' ج.م';
    if (!r.phone) { this.toast.show('مفيش موبايل للعضو', 'err'); return; }
    window.open(waLink(r.phone, txt), '_blank');
  }
}
