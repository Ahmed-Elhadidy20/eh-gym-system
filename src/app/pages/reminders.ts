import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { ReminderType } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { fillTemplate, fmtDate, REMINDER_LABEL, todayISO, waLink } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-reminders',
  imports: [FormsModule, Icon],
  template: `
    <div class="grid kpis" style="grid-template-columns:repeat(3,1fr)">
      <div class="kpi">
        <div class="kpi-icon tint-amber"><app-icon name="alert" /></div>
        <div><div class="label">محتاجين رسالة</div><div class="value">{{ pending() }}</div><div class="hint">في التابات كلها</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="check" /></div>
        <div><div class="label">اتواصلنا معاهم</div><div class="value">{{ sentToday() }}</div><div class="hint">النهاردة</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-blue"><app-icon name="phone" /></div>
        <div><div class="label">رسايل الواتساب</div><div class="value">{{ db.reminders().length }}</div><div class="hint">إجمالي مسجّل</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-body" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        <b>مستحق النهاردة:</b>
        <button class="chip" [class.active]="tab() === 'd7'" (click)="setTab('d7')">قبل ٧ أيام — {{ countOf('d7') }}</button>
        <button class="chip" [class.active]="tab() === 'd3'" (click)="setTab('d3')">قبل ٣ أيام — {{ countOf('d3') }}</button>
        <button class="chip" [class.active]="tab() === 'd0'" (click)="setTab('d0')">يوم الانتهاء — {{ countOf('d0') }}</button>
        <button class="chip" [class.active]="tab() === 'renewal'" (click)="setTab('renewal')">تجديد — {{ countOf('renewal') }}</button>
        <span class="cell-sub" style="flex:1;min-width:220px">الرسايل بتتجهز لوحدها كل يوم بالترتيب ده، والإرسال بضغطة منك. الإرسال التلقائي الكامل محتاج WhatsApp Business API.</span>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>تذكيرات واتساب</h3>
        <div class="spacer"></div>
        <div class="search" style="max-width:260px">
          <app-icon name="search" />
          <input placeholder="ابحث باسم العضو" [ngModel]="search()" (ngModelChange)="search.set($event)" />
        </div>
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="chips">
          @for (t of tabs; track t.key) {
            <button class="chip" [class.active]="tab() === t.key" (click)="setTab(t.key)">
              {{ t.label }}
              <b style="margin-right:6px">{{ countOf(t.key) }}</b>
            </button>
          }
        </div>

        @if (auth.isAdmin()) {
          <div class="tpl-box">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
              <b>قالب الرسالة — {{ labelOf(tab()) }}</b>
              <div class="spacer" style="flex:1"></div>
              <span class="cell-sub">المتغيرات: {{ '{{name}}' }} {{ '{{gym}}' }} {{ '{{days}}' }} {{ '{{end}}' }} {{ '{{code}}' }} {{ '{{phone}}' }}</span>
              <button class="btn sm ghost" (click)="saveTemplate()">حفظ القالب</button>
            </div>
            <textarea rows="3" [ngModel]="tpl()" (ngModelChange)="tpl.set($event)"></textarea>
          </div>
        }

        <div class="list">
          @for (r of rows(); track r.member.id) {
            <div class="list-row">
              <div class="avatar sm">{{ r.member.name.charAt(0) }}</div>
              <div class="grow">
                <b>{{ r.member.name }}</b>
                <small>
                  {{ r.member.code }} — <span dir="ltr">{{ r.member.phone }}</span>
                  @if (r.sub) { · {{ r.sub.planName }} · ينتهي {{ fmtDate(r.sub.endDate) }} }
                </small>
              </div>
              @if (r.sub && tab() !== 'welcome') {
                <span [class]="'badge ' + (r.left < 0 ? 'red' : r.left === 0 ? 'amber' : 'blue')">
                  {{ r.left < 0 ? 'منتهي من ' + (-r.left) + ' يوم' : r.left === 0 ? 'ينتهي النهاردة' : 'باقي ' + r.left + ' يوم' }}
                </span>
              }
              @if (r.sent) {
                <span class="badge green">اتواصلنا {{ shortDate(r.sent.sentAt) }}</span>
              }
              <div style="display:flex;gap:6px">
                <button class="btn sm green" (click)="send(r)"><app-icon name="phone" /> واتساب</button>
                @if (!r.sent) { <button class="btn sm ghost" (click)="markSent(r)">تم</button> }
              </div>
            </div>
          } @empty {
            <div class="empty"><b>مفيش حد في القائمة دي</b>كل الرسايل اتبعتت أو مفيش حالات مطابقة</div>
          }
        </div>
      </div>
    </div>
  `,
})
export class RemindersPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);

  fmtDate = fmtDate;
  search = signal('');
  tab = signal<ReminderType>('d7');
  tpl = signal('');

  tabs: { key: ReminderType; label: string }[] = [
    { key: 'welcome', label: 'ترحيب' },
    { key: 'd7', label: 'قبل ٧ أيام' },
    { key: 'd3', label: 'قبل ٣ أيام' },
    { key: 'd0', label: 'يوم الانتهاء' },
    { key: 'renewal', label: 'تجديد' },
  ];

  constructor() {
    queueMicrotask(() => this.tpl.set(this.db.template(this.tab())));
  }

  setTab(t: ReminderType) {
    this.tab.set(t);
    this.tpl.set(this.db.template(t));
  }

  labelOf(t: ReminderType) { return REMINDER_LABEL[t] ?? t; }

  countOf(t: ReminderType) {
    return this.db.reminderBuckets()[t].filter((x) => !this.db.wasSent(x.member.id, t, x.sub?.id)).length;
  }

  pending = this.db.pendingReminderCount;
  sentToday = computed(() => this.db.reminders().filter((r) => r.sentAt.slice(0, 10) === todayISO()).length);

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    const t = this.tab();
    return this.db.reminderBuckets()[t]
      .filter((x) => !q || x.member.name.toLowerCase().includes(q) || x.member.phone.includes(q) || x.member.code.toLowerCase().includes(q))
      .map((x) => ({ ...x, sent: this.db.wasSent(x.member.id, t, x.sub?.id) }))
      .sort((a, b) => Number(!!a.sent) - Number(!!b.sent));
  });

  shortDate(iso: string) {
    return fmtDate(iso.slice(0, 10));
  }

  private message(member: { name: string; phone: string; code: string }, sub: { endDate: string } | undefined, left: number) {
    return fillTemplate(this.db.template(this.tab()), {
      name: member.name,
      gym: this.db.settings().gymName,
      phone: this.db.settings().phone,
      code: member.code,
      end: sub ? fmtDate(sub.endDate) : '',
      days: String(Math.abs(left)),
    });
  }

  send(r: { member: { id: string; name: string; phone: string; code: string }; sub?: { id: string; endDate: string }; left: number }) {
    const text = this.message(r.member, r.sub, r.left);
    window.open(waLink(r.member.phone, text), '_blank');
    this.markSent(r);
  }

  markSent(r: { member: { id: string; name: string }; sub?: { id: string } }) {
    const before = this.db.wasSent(r.member.id, this.tab(), r.sub?.id);
    this.db.logReminder(r.member.id, this.tab(), r.sub?.id);
    const created = this.db.reminders().find(
      (x) => x.memberId === r.member.id && x.type === this.tab() && (this.tab() === 'welcome' || x.subscriptionId === r.sub?.id),
    );
    this.toast.undo('تم تسجيل التواصل مع ' + r.member.name, () => {
      if (!before && created) this.db.undoReminder(created.id);
    });
  }

  saveTemplate() {
    const field = this.tab() === 'welcome' ? 'msgWelcome' : this.tab() === 'd7' ? 'msg7' : this.tab() === 'd3' ? 'msg3' : this.tab() === 'd0' ? 'msg0' : 'msgRenewal';
    this.db.updateTemplate(field, this.tpl());
    this.toast.show('تم حفظ قالب ' + this.labelOf(this.tab()));
  }
}
