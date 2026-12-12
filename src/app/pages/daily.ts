import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { addDays, daysLeft, fillTemplate, fmtDate, fmtMoney, todayISO, waLink } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-daily',
  imports: [FormsModule, Icon],
  template: `
    <div class="grid kpis">
      <div class="kpi">
        <div class="kpi-icon tint-blue"><app-icon name="check" /></div>
        <div><div class="label">حضور النهاردة</div><div class="value">{{ db.todayCheckins().length }}</div><div class="hint">منهم {{ db.inside().length }} لسه جوه</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="cash" /></div>
        <div><div class="label">إيراد النهاردة</div><div class="value">{{ fmt(revenue()) }}</div><div class="hint">اشتراكات {{ fmt(db.todayRevenue()) }} + متجر {{ fmt(db.todayShop()) }}</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-red"><app-icon name="card" /></div>
        <div><div class="label">مصروف النهاردة</div><div class="value">{{ fmt(expenses()) }}</div><div class="hint">ج.م</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon" [class.tint-blue]="net() >= 0" [class.tint-red]="net() < 0"><app-icon name="chart" /></div>
        <div><div class="label">صافي النهاردة</div><div class="value">{{ fmt(net()) }}</div><div class="hint">إيراد − مصروف</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>تقرير يوم {{ fmtDate(today) }}</h3>
        <div class="spacer"></div>
        <button class="btn ghost sm" (click)="print()"><app-icon name="print" /> طباعة</button>
        <button class="btn" (click)="sendOwner()"><app-icon name="phone" /> ابعته لصاحب الجيم واتساب</button>
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:16px">
        @if (!db.settings().ownerPhone) {
          <div class="err-msg">مفيش رقم لصاحب الجيم — ضيفه من الإعدادات عشان الزرار يشتغل.</div>
        }
        <pre class="report-box">{{ reportText() }}</pre>
      </div>
    </div>

    <div class="split">
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="card">
          <div class="card-head"><h3>ساعات الذروة (متوسط آخر ١٤ يوم)</h3></div>
          <div class="card-body">
            <div class="bars" style="height:150px">
              @for (h of peak(); track h.hour) {
                <div class="bar-col">
                  <b>{{ h.avg }}</b>
                  <div class="bar" [style.height.%]="maxPeak() ? (h.avg / maxPeak()) * 100 : 0" [style.background]="h.avg >= maxPeak() * 0.8 ? 'linear-gradient(180deg,#fb923c,#ea580c)' : 'linear-gradient(180deg,#60a5fa,#2563eb)'"></div>
                  <small>{{ h.hour }}</small>
                </div>
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>اشتراكات هتنتهي خلال ٧ أيام</h3><div class="spacer"></div><span class="badge amber">{{ db.expiring().length }}</span></div>
          <div class="card-body list">
            @for (x of db.expiring().slice(0, 6); track x.sub.id) {
              <div class="list-row">
                <div class="avatar sm">{{ x.member.name.charAt(0) }}</div>
                <div class="grow"><b>{{ x.member.name }}</b><small>{{ x.sub.planName }} — ينتهي {{ fmtDate(x.sub.endDate) }}</small></div>
                <span class="badge blue">باقي {{ left(x.sub.endDate) }} يوم</span>
              </div>
            } @empty { <div class="empty">مفيش اشتراكات قربت تنتهي</div> }
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="card">
          <div class="card-head"><h3>جوه الجيم دلوقتي</h3><div class="spacer"></div><span class="badge green">{{ db.inside().length }}</span></div>
          <div class="card-body list">
            @for (c of inside(); track c.id) {
              <div class="list-row">
                <div class="avatar sm">{{ name(c.memberId).charAt(0) }}</div>
                <div class="grow"><b>{{ name(c.memberId) }}</b><small>دخل {{ time(c.at) }}</small></div>
                @if (auth.canWrite()) { <button class="btn sm ghost" (click)="out(c.id)">خروج</button> }
              </div>
            } @empty { <div class="empty">مفيش حد جوه الجيم</div> }
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>أعضاء ما جوش من ١٤ يوم</h3><div class="spacer"></div><span class="badge red">{{ silent().length }}</span></div>
          <div class="card-body list">
            @for (s of silent().slice(0, 6); track s.id) {
              <div class="list-row">
                <div class="avatar sm">{{ s.name.charAt(0) }}</div>
                <div class="grow"><b>{{ s.name }}</b><small>{{ s.plan }}</small></div>
                <span class="badge slate">{{ s.days }} يوم</span>
              </div>
            } @empty { <div class="empty">كل الأعضاء بيحضروا</div> }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class DailyPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);

  fmt = fmtMoney;
  fmtDate = fmtDate;
  left = daysLeft;
  today = todayISO();

  revenue = computed(() => this.db.todayRevenue() + this.db.todayShop());
  expenses = computed(() => this.db.expensesIn(this.today, this.today).reduce((a, e) => a + e.amount, 0));
  net = computed(() => this.revenue() - this.expenses());
  peak = this.db.peakHours;
  maxPeak = computed(() => Math.max(1, ...this.peak().map((h) => h.avg)));
  inside = this.db.inside;

  silent = computed(() => {
    const from = addDays(this.today, -14);
    return this.db.members()
      .map((m) => {
        const sub = this.db.currentSub(m.id);
        if (!sub || sub.endDate < this.today) return null;
        const last = this.db.checkinsOf(m.id)[0];
        if (last && last.at.slice(0, 10) >= from) return null;
        return { id: m.id, name: m.name, plan: sub.planName, days: last ? -daysLeft(last.at.slice(0, 10)) : 999 };
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => b.days - a.days);
  });

  name(id: string) { return this.db.memberName(id); }
  time(iso: string) { return new Date(iso).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }); }

  out(checkinId: string) {
    this.db.checkOut(checkinId);
    this.toast.show('تم تسجيل الخروج');
  }

  reportText = computed(() =>
    fillTemplate(this.db.template('msgDaily'), {
      gym: this.db.settings().gymName,
      date: fmtDate(this.today),
      attendance: String(this.db.todayCheckins().length),
      revenue: this.fmt(this.revenue()),
      expenses: this.fmt(this.expenses()),
      expiring: String(this.db.expiring().length),
      silent: String(this.silent().length),
      debts: this.fmt(this.db.debts().reduce((a, d) => a + (d.sub.createdAt === this.today ? d.remaining : 0), 0)),
    }),
  );

  sendOwner() {
    const phone = this.db.settings().ownerPhone || '201000412617';
    if (!phone) { this.toast.show('ضيف رقم صاحب الجيم من الإعدادات الأول', 'err'); return; }
    window.open(waLink(phone, this.reportText()), '_blank');
  }

  print() { window.print(); }
}
