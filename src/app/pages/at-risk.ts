import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { daysLeft, fillTemplate, fmtDate, fmtMoney, SUB_LABEL, subState, waLink } from '../core/util';
import { Icon } from '../shared/icon';

type Filter = 'all' | 'expired' | 'expiring' | 'silent';

@Component({
  selector: 'app-at-risk',
  imports: [FormsModule, RouterLink, Icon],
  template: `
    <div class="grid kpis">
      <div class="kpi">
        <div class="kpi-icon tint-red"><app-icon name="alert" /></div>
        <div><div class="label">أعضاء في خطر</div><div class="value">{{ rows().length }}</div><div class="hint">محتاجين مكالمة قبل ما يمشوا</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-amber"><app-icon name="cash" /></div>
        <div><div class="label">قيمة معرضة للفقد</div><div class="value">{{ fmt(totalValue()) }}</div><div class="hint">ج.م — قيمة اشتراكاتهم</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-slate"><app-icon name="users" /></div>
        <div><div class="label">ما حضروش ١٤ يوم</div><div class="value">{{ silentCount() }}</div><div class="hint">من القائمة</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-blue"><app-icon name="phone" /></div>
        <div><div class="label">اتواصلنا معاهم</div><div class="value">{{ contactedCount() }}</div><div class="hint">فيهم رسالة مسجلة</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>أعضاء في خطر</h3>
        <div class="spacer"></div>
        <div class="search" style="max-width:260px">
          <app-icon name="search" />
          <input placeholder="ابحث بالاسم أو الموبايل" [ngModel]="search()" (ngModelChange)="search.set($event)" />
        </div>
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="chips">
          @for (f of filters; track f.key) {
            <button class="chip" [class.active]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }}</button>
          }
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>العضو</th><th>الباقة</th><th>ينتهي</th><th>الحالة</th><th>آخر حضور</th><th>حضور ١٤ يوم</th><th>القيمة</th><th></th></tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.member.id) {
                <tr>
                  <td>
                    <div class="cell-main">{{ r.member.name }}</div>
                    <div class="cell-sub">{{ r.member.code }} — <span dir="ltr">{{ r.member.phone }}</span></div>
                  </td>
                  <td class="cell-sub">{{ r.sub.planName }}</td>
                  <td>
                    {{ fmtDate(r.sub.endDate) }}
                    <div class="cell-sub">{{ r.left < 0 ? 'منتهي من ' + (-r.left) + ' يوم' : r.left === 0 ? 'النهاردة' : 'باقي ' + r.left + ' يوم' }}</div>
                  </td>
                  <td><span [class]="'badge ' + cls(r.state)">{{ label(r.state) }}</span></td>
                  <td class="cell-sub">{{ r.lastDays === 999 ? 'لسه محضرش' : 'من ' + r.lastDays + ' يوم' }}</td>
                  <td>
                    <span [class]="'badge ' + (r.visits14 === 0 ? 'red' : r.visits14 < 3 ? 'amber' : 'green')">{{ r.visits14 }}</span>
                  </td>
                  <td><b>{{ fmt(r.value) }} ج.م</b></td>
                  <td>
                    <div class="row-actions">
                      <button class="btn sm green" (click)="whatsapp(r)"><app-icon name="phone" /> واتساب</button>
                      <a class="btn sm ghost" [routerLink]="['/subscriptions']" [queryParams]="{ member: r.member.id }">تجديد</a>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="8"><div class="empty"><b>مفيش حد في الخطر دلوقتي</b>كل الأعضاء نشطين وبيحضروا</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class AtRiskPage {
  db = inject(Db);
  private toast = inject(Toast);

  fmt = fmtMoney;
  fmtDate = fmtDate;
  search = signal('');
  filter = signal<Filter>('all');

  filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'expired', label: 'منتهي' },
    { key: 'expiring', label: 'قرب ينتهي' },
    { key: 'silent', label: 'ما بيحضرش' },
  ];

  all = this.db.atRisk;

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.all()
      .filter((x) => !q || x.member.name.toLowerCase().includes(q) || x.member.phone.includes(q) || x.member.code.toLowerCase().includes(q))
      .filter((x) => {
        if (f === 'expired') return x.left < 0;
        if (f === 'expiring') return x.left >= 0;
        if (f === 'silent') return x.visits14 === 0;
        return true;
      });
  });

  totalValue = computed(() => this.rows().reduce((a, r) => a + r.value, 0));
  silentCount = computed(() => this.rows().filter((r) => r.visits14 === 0).length);
  contactedCount = computed(() => this.rows().filter((r) => !!this.db.wasSent(r.member.id, 'renewal', r.sub.id)).length);

  label(state: string) { return SUB_LABEL[state as keyof typeof SUB_LABEL] ?? state; }
  cls(state: string) {
    return { active: 'green', expiring: 'amber', frozen: 'blue', expired: 'red', finished: 'slate', upcoming: 'slate' }[state as string] ?? 'slate';
  }

  whatsapp(r: { member: { id: string; name: string; phone: string; code: string }; sub: { id: string; endDate: string }; left: number }) {
    const text = fillTemplate(this.db.template('renewal'), {
      name: r.member.name,
      gym: this.db.settings().gymName,
      phone: this.db.settings().phone,
      code: r.member.code,
      end: fmtDate(r.sub.endDate),
      days: String(Math.abs(r.left)),
    });
    window.open(waLink(r.member.phone, text), '_blank');
    this.db.logReminder(r.member.id, 'renewal', r.sub.id);
    this.toast.show('تم تسجيل التواصل مع ' + r.member.name);
  }
}
