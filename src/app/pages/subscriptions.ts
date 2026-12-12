import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { SubActions } from '../core/actions';
import { Auth } from '../core/auth';
import { Db } from '../core/store';
import { daysLeft, fmtDate, fmtMoney, SUB_LABEL, subState, SubState } from '../core/util';
import { FreezeDialog } from '../shared/freeze-dialog';
import { Icon } from '../shared/icon';
import { SubForm } from '../shared/sub-form';

type Filter = 'all' | 'active' | 'expiring' | 'expired' | 'frozen';

@Component({
  selector: 'app-subscriptions',
  imports: [FormsModule, Icon, SubForm, FreezeDialog],
  template: `
    <div class="grid kpis" style="grid-template-columns:repeat(3,1fr)">
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="users" /></div>
        <div><div class="label">اشتراكات نشطة</div><div class="value">{{ activeCount() }}</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-amber"><app-icon name="alert" /></div>
        <div><div class="label">هتنتهي خلال {{ alertDays() }} أيام</div><div class="value">{{ expiringCount() }}</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-orange"><app-icon name="cash" /></div>
        <div><div class="label">تحصيل الشهر</div><div class="value">{{ fmt(db.monthRevenue()) }}</div><div class="hint">ج.م</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>الاشتراكات ({{ rows().length }})</h3>
        <div class="spacer"></div>
        @if (auth.canWrite()) { <button class="btn" (click)="newOpen.set(true)"><app-icon name="plus" /> اشتراك جديد</button> }
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="toolbar">
          <div class="search">
            <app-icon name="search" />
            <input placeholder="ابحث باسم العضو أو الكود" [ngModel]="search()" (ngModelChange)="search.set($event); page.set(0)" />
          </div>
          <div class="chips">
            @for (f of filters; track f.key) {
              <button class="chip" [class.active]="filter() === f.key" (click)="filter.set(f.key); page.set(0)">{{ f.label }}</button>
            }
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>العضو</th><th>الباقة</th><th>البداية</th><th>النهاية</th><th>المتبقي</th><th>المدفوع</th><th>الحالة</th><th></th></tr></thead>
            <tbody>
              @for (r of paged(); track r.m.id) {
                <tr>
                  <td>
                    <div class="cell-main">{{ r.m.name }}</div>
                    <div class="cell-sub">{{ r.m.code }}</div>
                  </td>
                  <td>{{ r.sub.planName }}</td>
                  <td class="cell-sub">{{ fmtDate(r.sub.startDate) }}</td>
                  <td>
                    {{ fmtDate(r.sub.endDate) }}
                    @if (r.sub.frozenUntil) { <div class="cell-sub">موقوف لحد {{ fmtDate(r.sub.frozenUntil) }}</div> }
                    @if (r.sub.frozenReason) { <div class="cell-sub">{{ r.sub.frozenReason }}</div> }
                  </td>
                  <td>{{ r.left >= 0 ? r.left + ' يوم' : 'متأخر ' + (-r.left) }}</td>
                  <td>{{ fmt(r.sub.paid) }} / {{ fmt(r.sub.price - r.sub.discount) }}</td>
                  <td><span [class]="'badge ' + r.cls">{{ r.label }}</span></td>
                  <td>
                    <div class="row-actions">
                      @if (auth.canWrite()) {
                        <button class="btn sm" (click)="start(r.m.id, r.sub.id)">تجديد</button>
                        @if (r.sub.frozenUntil) {
                          <button class="btn sm ghost" (click)="unfreeze(r.sub.id)">إلغاء التجميد</button>
                        } @else if (r.st !== 'expired' && r.st !== 'finished') {
                          <button class="btn sm ghost" (click)="freezeFor.set(r.sub.id)">تجميد</button>
                        }
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="8"><div class="empty"><b>مفيش اشتراكات في الفلتر ده</b></div></td></tr>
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

    @if (newOpen()) {
      <div class="overlay" (click)="newOpen.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>اشتراك جديد — اختار العضو</h3>
            <button class="icon-btn" (click)="newOpen.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="search" style="max-width:none;margin-bottom:12px">
              <app-icon name="search" />
              <input placeholder="اسم العضو أو الموبايل" [ngModel]="pickQ()" (ngModelChange)="pickQ.set($event)" />
            </div>
            <div class="list" style="max-height:340px;overflow:auto">
              @for (m of pickList(); track m.id) {
                <button class="list-row" style="background:none;border:0;width:100%;cursor:pointer;text-align:right" (click)="pick(m.id)">
                  <div class="avatar sm">{{ m.name.charAt(0) }}</div>
                  <div class="grow"><b>{{ m.name }}</b><small>{{ m.code }} — {{ m.phone }}</small></div>
                  <span [class]="'badge ' + statusCls(m.id)">{{ statusLabel(m.id) }}</span>
                </button>
              } @empty { <div class="empty">مفيش نتائج</div> }
            </div>
          </div>
        </div>
      </div>
    }

    @if (subFor(); as s) {
      <app-sub-form [memberId]="s.memberId" [subId]="s.subId" (closed)="subFor.set(null)" (done)="onDone()" />
    }

    @if (freezeFor()) {
      <app-freeze-dialog [subId]="freezeFor()!" (closed)="freezeFor.set(null)" (done)="freezeFor.set(null)" />
    }
  `,
})
export class SubscriptionsPage {
  db = inject(Db);
  auth = inject(Auth);
  private actions = inject(SubActions);
  private route = inject(ActivatedRoute);

  fmt = fmtMoney;
  fmtDate = fmtDate;
  left = daysLeft;
  alertDays = this.db.alertDays;

  search = signal('');
  filter = signal<Filter>('all');
  page = signal(0);
  pageSize = 12;
  newOpen = signal(false);
  pickQ = signal('');
  subFor = signal<{ memberId: string; subId: string | null } | null>(null);
  freezeFor = signal<string | null>(null);

  filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'active', label: 'نشط' },
    { key: 'expiring', label: 'قرب ينتهي' },
    { key: 'expired', label: 'منتهي' },
    { key: 'frozen', label: 'موقوف' },
  ];

  constructor() {
    const member = this.route.snapshot.queryParamMap.get('member');
    if (member) this.subFor.set({ memberId: member, subId: null });
  }

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.db.members()
      .map((m) => ({ m, sub: this.db.currentSub(m.id) }))
      .filter((x): x is { m: ReturnType<Db['member']> & object; sub: NonNullable<ReturnType<Db['currentSub']>> } => !!x.sub)
      .filter((x) => !q || x.m.name.toLowerCase().includes(q) || x.m.code.toLowerCase().includes(q))
      .map((x) => {
        const st = subState(x.sub, this.alertDays());
        return { ...x, left: daysLeft(x.sub.endDate), label: SUB_LABEL[st], cls: this.clsOf(st), st };
      })
      .filter((r) => {
        if (f === 'all') return true;
        if (f === 'active') return r.st === 'active' || r.st === 'expiring';
        return r.st === f;
      })
      .sort((a, b) => a.sub.endDate.localeCompare(b.sub.endDate));
  });

  pageCount = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize)));
  paged = computed(() => {
    const p = Math.min(this.page(), this.pageCount() - 1);
    return this.rows().slice(p * this.pageSize, p * this.pageSize + this.pageSize);
  });
  first = computed(() => (this.rows().length ? Math.min(this.page(), this.pageCount() - 1) * this.pageSize + 1 : 0));
  last = computed(() => Math.min(this.rows().length, (Math.min(this.page(), this.pageCount() - 1) + 1) * this.pageSize));

  activeCount = computed(() => this.db.activeMembers().length);
  expiringCount = computed(() => this.db.expiring().length);

  pickList = computed(() => {
    const q = this.pickQ().trim().toLowerCase();
    return this.db.members().filter((m) => !q || m.name.toLowerCase().includes(q) || m.phone.includes(q) || m.code.toLowerCase().includes(q)).slice(0, 8);
  });

  private clsOf(st: SubState) {
    return { active: 'green', expiring: 'amber', frozen: 'blue', expired: 'red', finished: 'slate', upcoming: 'slate' }[st];
  }

  statusLabel(id: string) {
    const st = this.db.statusOf(id).state;
    return st === 'none' ? 'بدون اشتراك' : SUB_LABEL[st];
  }

  statusCls(id: string) {
    const st = this.db.statusOf(id).state;
    return st === 'none' ? 'slate' : this.clsOf(st);
  }

  start(memberId: string, subId: string | null) {
    this.subFor.set({ memberId, subId });
  }

  pick(memberId: string) {
    this.newOpen.set(false);
    this.subFor.set({ memberId, subId: null });
  }

  onDone() {
    this.subFor.set(null);
  }

  freeze(subId: string) { this.freezeFor.set(subId); }

  unfreeze(subId: string) { void this.actions.unfreeze(subId); }
}
