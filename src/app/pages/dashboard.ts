import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { Db } from '../core/store';
import { fmtMoney, fmtTime, daysLeft, SUB_LABEL, subState } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, Icon],
  template: `
    <div class="grid kpis kpis-5">
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="users" /></div>
        <div>
          <div class="label">مشتركين نشطين</div>
          <div class="value">{{ kpis().active }}</div>
          <div class="hint">من إجمالي {{ totalMembers() }} عضو</div>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-blue"><app-icon name="check" /></div>
        <div>
          <div class="label">حضور النهاردة</div>
          <div class="value">{{ kpis().today }}</div>
          <div class="hint">تسجيل حضور</div>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-amber"><app-icon name="alert" /></div>
        <div>
          <div class="label">اشتراكات هتنتهي</div>
          <div class="value">{{ kpis().expiring }}</div>
          <div class="hint">خلال {{ alertDays() }} أيام</div>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-orange"><app-icon name="cash" /></div>
        <div>
          <div class="label">إيراد الشهر</div>
          <div class="value">{{ fmt(kpis().revenue) }}</div>
          <div class="hint">ج.م — النهاردة {{ fmt(kpis().todayRevenue) }}</div>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi-icon" [class.tint-blue]="kpis().profit >= 0" [class.tint-red]="kpis().profit < 0"><app-icon name="chart" /></div>
        <div>
          <div class="label">صافي ربح الشهر</div>
          <div class="value">{{ fmt(kpis().profit) }}</div>
          <div class="hint">الإيراد {{ fmt(kpis().revenue) }} − المصروف {{ fmt(kpis().expenses) }}</div>
        </div>
      </div>
    </div>

    <div class="split">
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="card">
          <div class="card-head">
            <h3>الحضور آخر ٧ أيام</h3>
            <div class="spacer"></div>
            <span class="badge slate">{{ weekTotal() }} تسجيل</span>
          </div>
          <div class="card-body">
            <div class="bars">
              @for (d of att(); track d.date) {
                <div class="bar-col">
                  <b>{{ d.count }}</b>
                  <div class="bar" [style.height.%]="maxAtt() ? (d.count / maxAtt()) * 100 : 0"></div>
                  <small>{{ dayLabel(d.date) }}</small>
                </div>
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>اشتراكات قربت تنتهي</h3>
            <div class="spacer"></div>
            <a class="link-btn" routerLink="/subscriptions">عرض الكل</a>
          </div>
          <div class="card-body">
            @if (expiring().length === 0) {
              <div class="empty"><b>مفيش اشتراكات قربت تنتهي</b>كل الاشتراكات تمام</div>
            } @else {
              <div class="list">
                @for (x of expiring().slice(0, 5); track x.sub.id) {
                  <div class="list-row">
                    <div class="avatar sm">{{ x.member.name.charAt(0) }}</div>
                    <div class="grow">
                      <b>{{ x.member.name }}</b>
                      <small>{{ x.sub.planName }} — ينتهي {{ x.sub.endDate }}</small>
                    </div>
                    <span [class]="'badge ' + leftBadge(x.sub.endDate)">باقي {{ left(x.sub.endDate) }} يوم</span>
                    @if (auth.canWrite()) {
                      <a class="btn sm" [routerLink]="['/subscriptions']" [queryParams]="{ member: x.member.id }">تجديد</a>
                    }
                  </div>
                }
              </div>
            }
          </div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="card">
          <div class="card-head"><h3>آخر تسجيلات الحضور</h3><div class="spacer"></div><a class="link-btn" routerLink="/checkin">تسجيل</a></div>
          <div class="card-body">
            @if (latest().length === 0) {
              <div class="empty"><b>مفيش حضور النهاردة</b>أول تسجيل هيظهر هنا</div>
            } @else {
              <div class="list">
                @for (c of latest(); track c.id) {
                  <div class="list-row">
                    <div class="avatar sm">{{ c.name.charAt(0) }}</div>
                    <div class="grow"><b>{{ c.name }}</b><small>{{ c.planName }}</small></div>
                    <span class="cell-sub">{{ time(c.at) }}</span>
                  </div>
                }
              </div>
            }
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>توزيع الباقات</h3></div>
          <div class="card-body">
            @for (p of planDist(); track p.name) {
              <div class="hbar">
                <span>{{ p.name }}</span>
                <div class="hbar-track"><div class="hbar-fill" [style.width.%]="p.pct"></div></div>
                <b>{{ p.count }}</b>
              </div>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class DashboardPage {
  private db = inject(Db);
  private auth = inject(Auth);

  fmt = fmtMoney;
  time = fmtTime;
  left = daysLeft;
  alertDays = this.db.alertDays;
  totalMembers = computed(() => this.db.members().length);

  kpis = computed(() => ({
    active: this.db.activeMembers().length,
    today: this.db.todayCheckins().length,
    expiring: this.db.expiring().length,
    revenue: this.db.monthRevenue(),
    todayRevenue: this.db.todayRevenue(),
    expenses: this.db.monthExpenses(),
    profit: this.db.monthProfit(),
  }));

  att = computed(() => this.db.attendanceByDay(7));
  maxAtt = computed(() => Math.max(1, ...this.att().map((a) => a.count)));
  weekTotal = computed(() => this.att().reduce((a, b) => a + b.count, 0));

  expiring = this.db.expiring;

  latest = computed(() =>
    this.db.todayCheckins().slice(0, 6).map((c) => {
      const sub = this.db.currentSub(c.memberId);
      return { ...c, name: this.db.memberName(c.memberId), planName: sub?.planName ?? 'بدون باقة' };
    }),
  );

  planDist = computed(() => {
    const subs = [...this.db.currentSubs().values()];
    const total = Math.max(1, subs.length);
    return this.db.plans().map((p) => {
      const count = subs.filter((s) => s.planId === p.id).length;
      return { name: p.name, count, pct: Math.round((count / total) * 100) };
    });
  });

  dayLabel(date: string): string {
    return new Date(date + 'T12:00:00').toLocaleDateString('ar-EG', { weekday: 'short' });
  }

  leftBadge(end: string): string {
    const l = daysLeft(end);
    return l <= 2 ? 'red' : l <= 4 ? 'amber' : 'blue';
  }

  stateLabel(s: { endDate: string }) {
    return SUB_LABEL[subState(s as never, this.alertDays())];
  }
}
