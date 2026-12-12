import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { addDays, daysLeft, EXPENSE_LABEL, fmtDate, fmtMoney, todayISO } from '../core/util';
import { Icon } from '../shared/icon';

type Preset = 'month' | '30' | '90' | 'year' | 'custom';

@Component({
  selector: 'app-reports',
  imports: [FormsModule, Icon],
  template: `
    <div class="card no-print">
      <div class="card-body toolbar">
        <div class="chips">
          @for (p of presets; track p.key) {
            <button class="chip" [class.active]="preset() === p.key" (click)="setPreset(p.key)">{{ p.label }}</button>
          }
        </div>
        <div class="field" style="min-width:150px"><label>من</label><input type="date" [ngModel]="from()" (ngModelChange)="from.set($event); preset.set('custom')" /></div>
        <div class="field" style="min-width:150px"><label>إلى</label><input type="date" [ngModel]="to()" (ngModelChange)="to.set($event); preset.set('custom')" /></div>
        <div class="search">
          <app-icon name="search" />
          <input placeholder="ابحث باسم العضو أو الكود" [ngModel]="search()" (ngModelChange)="search.set($event)" />
        </div>
        <div class="spacer" style="flex:1"></div>
        <button class="btn ghost sm" (click)="print()"><app-icon name="print" /> طباعة</button>
      </div>
    </div>

    <div class="print-head">
      <h2>{{ db.settings().gymName }} — تقرير من {{ fmtDate(from()) }} لـ {{ fmtDate(to()) }}</h2>
      <p>اتطبع في {{ fmtDate(today) }}</p>
    </div>

    <div class="grid kpis">
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="cash" /></div>
        <div><div class="label">إيراد الفترة (محصّل)</div><div class="value">{{ fmt(revTotal()) }}</div><div class="hint">ج.م — {{ payRows().length }} عملية</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-red"><app-icon name="card" /></div>
        <div><div class="label">مصروفات الفترة</div><div class="value">{{ fmt(expTotal()) }}</div><div class="hint">ج.م — {{ expRows().length }} بند</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon" [class.tint-blue]="profit() >= 0" [class.tint-red]="profit() < 0"><app-icon name="chart" /></div>
        <div><div class="label">صافي الربح</div><div class="value">{{ fmt(profit()) }}</div><div class="hint">إيراد − مصروفات</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-amber"><app-icon name="alert" /></div>
        <div><div class="label">ديون مستحقة</div><div class="value">{{ fmt(debtsTotal()) }}</div><div class="hint">على {{ debts().length }} عضو</div></div>
      </div>
    </div>

    <div class="split">
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="card">
          <div class="card-head"><h3>الإيراد والمصروف في الفترة</h3><div class="spacer"></div><b>صافي {{ fmt(profit()) }} ج.م</b></div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>البند</th><th>المبلغ</th></tr></thead>
                <tbody>
                  <tr><td class="cell-main">إيراد محصّل</td><td><b style="color:#16a34a">+ {{ fmt(revTotal()) }}</b></td></tr>
                  @for (e of expByCat(); track e.key) {
                    <tr><td>مصروف — {{ e.label }}</td><td style="color:#b91c1c">− {{ fmt(e.total) }}</td></tr>
                  }
                  <tr style="background:#f8fafc">
                    <td class="cell-main">صافي الربح</td>
                    <td><b [style.color]="profit() >= 0 ? '#16a34a' : '#b91c1c'">{{ fmt(profit()) }} ج.م</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>الإيراد حسب طريقة الدفع</h3></div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>الطريقة</th><th>عدد العمليات</th><th>الإجمالي</th><th>النسبة</th></tr></thead>
                <tbody>
                  @for (m of byMethod(); track m.key) {
                    <tr>
                      <td class="cell-main">{{ m.label }}</td>
                      <td>{{ m.count }}</td>
                      <td><b>{{ fmt(m.total) }} ج.م</b></td>
                      <td>{{ m.pct }}%</td>
                    </tr>
                  }
                  <tr style="background:#f8fafc"><td class="cell-main">الإجمالي</td><td>{{ payRows().length }}</td><td><b>{{ fmt(revTotal()) }} ج.م</b></td><td>100%</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>تعاقدات الباقات في الفترة</h3>
            <div class="spacer"></div>
            <span class="cell-sub">التعاقدات = المدفوع + المتبقي</span>
          </div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>الباقة</th><th>عدد التعاقدات</th><th>إجمالي التعاقدات</th><th>المدفوع منها</th><th>المتبقي</th></tr></thead>
                <tbody>
                  @for (p of planRows(); track p.id) {
                    <tr>
                      <td class="cell-main">{{ p.name }}</td>
                      <td>{{ p.count }}</td>
                      <td>{{ fmt(p.net) }} ج.م</td>
                      <td>{{ fmt(p.paid) }} ج.م</td>
                      <td [style.color]="p.remaining > 0 ? '#b45309' : ''">{{ fmt(p.remaining) }} ج.م</td>
                    </tr>
                  }
                  <tr style="background:#f8fafc">
                    <td class="cell-main">الإجمالي</td>
                    <td>{{ planTotals().count }}</td>
                    <td><b>{{ fmt(planTotals().net) }} ج.م</b></td>
                    <td><b>{{ fmt(planTotals().paid) }} ج.م</b></td>
                    <td><b>{{ fmt(planTotals().remaining) }} ج.م</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="cell-sub" style="margin-top:10px;line-height:1.8">
              الأرقام دي عن التعاقدات اللي اتسجلت في الفترة نفسها. «المدفوع منها» هو اللي اتدفع وقت التعاقد،
              و«الإيراد المحصّل» فوق بيعرض كل الفلوس اللي دخلت في الفترة حتى لو بتاعة تعاقد قديم.
            </p>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>كشف الديون المستحقة</h3><div class="spacer"></div><b>{{ fmt(debtsTotal()) }} ج.م</b></div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>العضو</th><th>الباقة</th><th>المتبقي</th><th>انتهى في</th><th>متأخر</th></tr></thead>
                <tbody>
                  @for (d of debts(); track d.subId) {
                    <tr>
                      <td><div class="cell-main">{{ d.name }}</div><div class="cell-sub">{{ d.code }}</div></td>
                      <td class="cell-sub">{{ d.plan }}</td>
                      <td><b>{{ fmt(d.remaining) }} ج.م</b></td>
                      <td class="cell-sub">{{ fmtDate(d.endDate) }}</td>
                      <td><span class="badge red">{{ d.late }} يوم</span></td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5"><div class="empty"><b>مفيش ديون مستحقة</b>كل الاشتراكات المنتهية متسدة</div></td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="card">
          <div class="card-head"><h3>نسبة التجديد</h3></div>
          <div class="card-body">
            <div class="value" style="font-size:30px;font-weight:800">{{ renewRate() }}%</div>
            <p class="cell-sub" style="line-height:1.8">
              {{ renewedCount() }} عضو جدّد من أصل {{ membersWithHistory() }} عضو عندهم اشتراك سابق.
            </p>
            <div class="hbar-track" style="height:10px"><div class="hbar-fill" [style.width.%]="renewRate()"></div></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>الحضور في الفترة</h3><div class="spacer"></div><span class="badge slate">{{ attTotal() }} تسجيل</span></div>
          <div class="card-body">
            <div class="bars" style="height:130px">
              @for (d of att(); track d.date) {
                <div class="bar-col">
                  <b>{{ d.count }}</b>
                  <div class="bar" style="background:linear-gradient(180deg,#60a5fa,#2563eb)" [style.height.%]="maxAtt() ? (d.count / maxAtt()) * 100 : 0"></div>
                  <small>{{ dayNum(d.date) }}</small>
                </div>
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>المدربين</h3></div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>المدرب</th><th>حصص</th><th>مشتركين</th><th>الراتب</th></tr></thead>
                <tbody>
                  @for (t of trainerRows(); track t.id) {
                    <tr>
                      <td class="cell-main">{{ t.name }}<div class="cell-sub">{{ t.specialty }}</div></td>
                      <td>{{ t.classes }}</td>
                      <td>{{ t.members }}</td>
                      <td>{{ fmt(t.salary) }}</td>
                    </tr>
                  } @empty { <tr><td colspan="4" class="cell-sub">مفيش مدربين مسجلين</td></tr> }
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>أكثر الأعضاء حضورًا</h3></div>
          <div class="card-body list">
            @for (m of topMembers(); track m.id; let i = $index) {
              <div class="list-row">
                <div class="avatar sm">{{ i + 1 }}</div>
                <div class="grow"><b>{{ m.name }}</b><small>{{ m.code }}</small></div>
                <span class="badge blue">{{ m.count }} حضور</span>
              </div>
            }
          </div>
        </div>

        <div class="card no-print">
          <div class="card-head"><h3>تصدير البيانات</h3></div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:10px">
            <button class="btn ghost" (click)="exportMembers()">تصدير الأعضاء (CSV)</button>
            <button class="btn ghost" (click)="exportPayments()">تصدير المدفوعات (CSV)</button>
            <button class="btn ghost" (click)="exportExpenses()">تصدير المصروفات (CSV)</button>
            <button class="btn ghost" (click)="exportCheckins()">تصدير الحضور (CSV)</button>
            <p class="cell-sub">الملفات بتفتح في Excel بالعربي.</p>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ReportsPage {
  db = inject(Db);
  private toast = inject(Toast);
  fmt = fmtMoney;
  fmtDate = fmtDate;
  today = todayISO();

  preset = signal<Preset>('month');
  from = signal(todayISO().slice(0, 8) + '01');
  to = signal(todayISO());
  search = signal('');

  presets: { key: Preset; label: string }[] = [
    { key: 'month', label: 'الشهر الحالي' },
    { key: '30', label: 'آخر ٣٠ يوم' },
    { key: '90', label: 'آخر ٣ شهور' },
    { key: 'year', label: 'السنة' },
  ];

  setPreset(p: Preset) {
    this.preset.set(p);
    const t = todayISO();
    if (p === 'month') { this.from.set(t.slice(0, 8) + '01'); this.to.set(t); }
    if (p === '30') { this.from.set(addDays(t, -30)); this.to.set(t); }
    if (p === '90') { this.from.set(addDays(t, -90)); this.to.set(t); }
    if (p === 'year') { this.from.set(t.slice(0, 4) + '-01-01'); this.to.set(t); }
  }

  private matchMember(id: string) {
    const q = this.search().trim().toLowerCase();
    if (!q) return true;
    const m = this.db.member(id);
    return !!m && (m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q));
  }

  payRows = computed(() => this.db.paymentsIn(this.from(), this.to()).filter((p) => this.matchMember(p.memberId)));
  revTotal = computed(() => this.payRows().reduce((a, p) => a + p.amount, 0));
  expRows = computed(() => this.db.expensesIn(this.from(), this.to()));
  expTotal = computed(() => this.expRows().reduce((a, e) => a + e.amount, 0));
  profit = computed(() => this.revTotal() - this.expTotal());

  expByCat = computed(() => {
    const map = new Map<string, number>();
    for (const e of this.expRows()) map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    return [...map.entries()]
      .map(([key, total]) => ({ key, label: EXPENSE_LABEL[key] ?? key, total }))
      .sort((a, b) => b.total - a.total);
  });

  byMethod = computed(() => {
    const rows = this.payRows();
    const total = Math.max(1, rows.reduce((a, p) => a + p.amount, 0));
    return (['cash', 'card', 'wallet'] as const).map((key) => {
      const list = rows.filter((p) => p.method === key);
      const sum = list.reduce((a, p) => a + p.amount, 0);
      return {
        key, label: key === 'cash' ? 'نقدي' : key === 'card' ? 'بطاقة' : 'محفظة',
        count: list.length, total: sum, pct: Math.round((sum / total) * 100),
      };
    });
  });

  planRows = computed(() => {
    const subs = this.db.subsCreatedIn(this.from(), this.to()).filter((s) => this.matchMember(s.memberId));
    return this.db.plans().map((p) => {
      const list = subs.filter((s) => s.planId === p.id);
      const net = list.reduce((a, s) => a + (s.price - s.discount), 0);
      const paid = list.reduce((a, s) => a + s.paid, 0);
      return { id: p.id, name: p.name, count: list.length, net, paid, remaining: Math.max(0, net - paid) };
    });
  });

  planTotals = computed(() => {
    const rows = this.planRows();
    return {
      count: rows.reduce((a, r) => a + r.count, 0),
      net: rows.reduce((a, r) => a + r.net, 0),
      paid: rows.reduce((a, r) => a + r.paid, 0),
      remaining: rows.reduce((a, r) => a + r.remaining, 0),
    };
  });

  debts = computed(() => {
    const t = todayISO();
    return this.db.subscriptions()
      .filter((s) => s.endDate < t && s.price - s.discount - s.paid > 0 && this.matchMember(s.memberId))
      .map((s) => {
        const m = this.db.member(s.memberId);
        return {
          subId: s.id, name: m?.name ?? '—', code: m?.code ?? '', plan: s.planName,
          remaining: Math.max(0, s.price - s.discount - s.paid), endDate: s.endDate,
          late: Math.max(0, -daysLeft(s.endDate)),
        };
      })
      .sort((a, b) => b.remaining - a.remaining);
  });

  debtsTotal = computed(() => this.debts().reduce((a, d) => a + d.remaining, 0));

  membersWithHistory = computed(() => {
    const ids = new Set(this.db.subscriptions().map((s) => s.memberId));
    return ids.size;
  });

  renewedCount = computed(() => {
    const counts = new Map<string, number>();
    for (const s of this.db.subscriptions()) counts.set(s.memberId, (counts.get(s.memberId) ?? 0) + 1);
    return [...counts.values()].filter((n) => n > 1).length;
  });

  renewRate = computed(() => {
    const total = this.membersWithHistory();
    return total ? Math.round((this.renewedCount() / total) * 100) : 0;
  });

  att = computed(() => {
    const out: { date: string; count: number }[] = [];
    const from = this.from();
    const days = Math.min(31, Math.max(1, Math.round((new Date(this.to()).getTime() - new Date(from).getTime()) / 86400000) + 1));
    for (let i = days - 1; i >= 0; i--) {
      const d = addDays(this.to(), -i);
      out.push({ date: d, count: this.db.checkins().filter((c) => c.at.slice(0, 10) === d).length });
    }
    return out;
  });

  maxAtt = computed(() => Math.max(1, ...this.att().map((a) => a.count)));
  attTotal = computed(() => this.att().reduce((a, b) => a + b.count, 0));

  trainerRows = computed(() =>
    this.db.trainers().map((t) => {
      const list = this.db.classes().filter((c) => c.trainerId === t.id);
      return {
        id: t.id, name: t.name, specialty: t.specialty, salary: t.salary,
        classes: list.length, members: list.reduce((a, c) => a + c.memberIds.length, 0),
      };
    }),
  );

  topMembers = computed(() => {
    const counts = new Map<string, number>();
    for (const c of this.db.checkins()) {
      if (c.at.slice(0, 10) < this.from() || c.at.slice(0, 10) > this.to()) continue;
      counts.set(c.memberId, (counts.get(c.memberId) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, count]) => ({ id, count, name: this.db.memberName(id), code: this.db.member(id)?.code ?? '' }))
      .filter((x) => !!this.db.member(x.id))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  });

  dayNum(date: string) { return date.slice(8, 10); }

  print() { window.print(); }

  private download(name: string, rows: string[][]) {
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    this.toast.show('تم تحميل ' + name);
  }

  exportMembers() {
    const rows = [['الكود', 'الاسم', 'الموبايل', 'النوع', 'تاريخ الانضمام', 'الباقة الحالية', 'حالة الاشتراك', 'ينتهي في']];
    for (const m of this.db.members()) {
      const st = this.db.statusOf(m.id);
      rows.push([m.code, m.name, m.phone, m.gender === 'male' ? 'ذكر' : 'أنثى', m.joinDate, st.sub?.planName ?? '', st.state, st.sub?.endDate ?? '']);
    }
    this.download('members.csv', rows);
  }

  exportPayments() {
    const rows = [['التاريخ', 'العضو', 'الكود', 'المبلغ', 'الطريقة', 'ملاحظة']];
    for (const p of this.payRows().slice().sort((a, b) => a.date.localeCompare(b.date))) {
      rows.push([p.date, this.db.memberName(p.memberId), this.db.member(p.memberId)?.code ?? '', String(p.amount), p.method, p.note ?? '']);
    }
    this.download('payments.csv', rows);
  }

  exportExpenses() {
    const rows = [['التاريخ', 'البند', 'المبلغ', 'ملاحظة']];
    for (const e of this.expRows().slice().sort((a, b) => a.date.localeCompare(b.date))) {
      rows.push([e.date, EXPENSE_LABEL[e.category] ?? e.category, String(e.amount), e.note ?? '']);
    }
    this.download('expenses.csv', rows);
  }

  exportCheckins() {
    const rows = [['التاريخ', 'الوقت', 'العضو', 'الكود']];
    for (const c of this.db.checkins().slice().sort((a, b) => a.at.localeCompare(b.at))) {
      rows.push([c.at.slice(0, 10), new Date(c.at).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }), this.db.memberName(c.memberId), this.db.member(c.memberId)?.code ?? '']);
    }
    this.download('attendance.csv', rows);
  }
}
