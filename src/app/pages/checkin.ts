import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Member } from '../core/models';
import { Db } from '../core/store';
import { Auth } from '../core/auth';
import { Toast } from '../core/toast';
import { daysLeft, fmtDate, fmtTime, SUB_LABEL, todayISO } from '../core/util';
import { Icon } from '../shared/icon';
import { QrScanner } from '../shared/qr-scanner';

@Component({
  selector: 'app-checkin',
  imports: [FormsModule, Icon, QrScanner],
  template: `
    <div class="checkin-hero">
      <h2>تسجيل حضور</h2>
      <p>اكتب اسم العضو أو رقم الموبايل أو كود العضو، وبعدين اضغط «تسجيل حضور».</p>
      <div class="checkin-search">
        <input
          placeholder="مثال: محمد / 01001234567 / G-0001"
          [ngModel]="q()"
          (ngModelChange)="onType($event)"
          (keydown.enter)="enter()"
          autofocus
        />
        @if (auth.canWrite()) {
          <button class="btn" (click)="enter()"><app-icon name="check" /> تسجيل</button>
          <button class="btn ghost" (click)="scanOpen.set(true)"><app-icon name="card" /> مسح QR</button>
        }
      </div>
    </div>

    @if (outcome(); as o) {
      <div class="result-card" [class.ok]="o.ok" [class.bad]="!o.ok">
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
          <div class="kpi-icon" [class.tint-green]="o.ok" [class.tint-red]="!o.ok"><app-icon [name]="o.ok ? 'check' : 'alert'" /></div>
          <div style="flex:1;min-width:180px">
            <b style="font-size:17px">{{ o.member?.name }}</b>
            <div class="cell-sub">{{ o.member?.code }} — {{ o.member?.phone }}</div>
            <div style="margin-top:4px;font-weight:700">{{ o.message }}</div>
            @if (o.sub) {
              <div class="cell-sub">{{ o.sub.planName }} — ينتهي {{ fmtDate(o.sub.endDate) }} ({{ left(o.sub.endDate) }} يوم)</div>
            }
          </div>
          @if (o.ok && lastCheckin()) {
            <button class="btn sm ghost" (click)="undoLast()">تراجع</button>
          }
          <button class="icon-btn" (click)="outcome.set(null)"><app-icon name="close" /></button>
        </div>
      </div>
    }

    @if (q().trim() && !outcome()) {
      <div class="card">
        <div class="card-head"><h3>نتائج البحث</h3></div>
        <div class="card-body list">
          @for (m of results(); track m.id) {
            <div class="list-row">
              <div class="avatar sm">{{ m.name.charAt(0) }}</div>
              <div class="grow">
                <b>{{ m.name }}</b>
                <small>{{ m.code }} — {{ m.phone }}</small>
              </div>
              <span [class]="'badge ' + statusCls(m.id)">{{ statusLabel(m.id) }}</span>
              @if (auth.canWrite()) {
                @if (alreadyToday(m.id)) {
                  <button class="btn sm" disabled>تم التسجيل النهاردة {{ timeOf(m.id) }}</button>
                } @else {
                  <button class="btn sm green" [disabled]="!canCheck(m.id) || busy().has(m.id)" (click)="doCheck(m)">تسجيل حضور</button>
                }
              }
            </div>
          } @empty {
            <div class="empty"><b>مفيش عضو بالاسم ده</b>جرّب الموبايل أو الكود، أو أضفه من صفحة الأعضاء</div>
          }
        </div>
      </div>
    }

    <div class="card">
      <div class="card-head">
        <h3>حضور النهاردة ({{ today().length }})</h3>
        <div class="spacer"></div>
        <span class="badge slate">{{ fmtDate(todayDate) }}</span>
      </div>
      <div class="card-body">
        @if (today().length === 0) {
          <div class="empty"><b>مفيش حضور لسه النهاردة</b>أول تسجيل هيظهر هنا</div>
        } @else {
          <div class="table-wrap">
            <table>
              <thead><tr><th>العضو</th><th>الكود</th><th>الوقت</th><th>الباقة</th></tr></thead>
              <tbody>
                @for (c of today(); track c.id) {
                  <tr>
                    <td class="cell-main">{{ c.name }}</td>
                    <td class="cell-sub">{{ c.code }}</td>
                    <td>{{ time(c.at) }}</td>
                    <td class="cell-sub">{{ c.planName }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    </div>

    @if (scanOpen()) {
      <app-qr-scanner (detected)="onScan($event)" (closed)="scanOpen.set(false)" />
    }
  `,
})
export class CheckinPage {
  private db = inject(Db);
  readonly auth = inject(Auth);
  private toast = inject(Toast);

  fmtDate = fmtDate;
  fmtTime = fmtTime;
  time = fmtTime;
  left = daysLeft;

  q = signal('');
  scanOpen = signal(false);
  lastCheckin = signal<string | null>(null);
  outcome = signal<{ ok: boolean; message: string; member?: Member; sub?: any } | null>(null);
  private route = inject(ActivatedRoute);
  private autoDone = false;
  /** عضو جاري تسجيله — يمنع الضغط المكرر قبل ما البيانات تتحدّث */
  busy = signal<Set<string>>(new Set());
  todayDate = todayISO();

  alreadyToday(id: string) {
    return this.db.checkins().some((c) => c.memberId === id && (c.date ?? c.at.slice(0, 10)) === this.todayDate);
  }

  timeOf(id: string) {
    const c = this.db.checkins().find((x) => x.memberId === id && (x.date ?? x.at.slice(0, 10)) === this.todayDate);
    return c ? this.fmtTime(c.at) : '';
  }

  results = computed(() => {
    const q = this.q().trim().toLowerCase();
    if (!q) return [];
    return this.db.members().filter((m) => m.name.toLowerCase().includes(q) || m.phone.includes(q) || m.code.toLowerCase().includes(q)).slice(0, 6);
  });

  today = computed(() =>
    this.db.todayCheckins().map((c) => ({
      ...c,
      name: this.db.memberName(c.memberId),
      code: this.db.member(c.memberId)?.code ?? '—',
      planName: this.db.currentSub(c.memberId)?.planName ?? '—',
    })),
  );

  constructor() {
    // لينك QR: /checkin?code=G-0001 — بيسجّل الحضور تلقائي لما البيانات تحمّل
    effect(() => {
      if (!this.db.ready() || this.autoDone) return;
      const code = this.route.snapshot.queryParamMap.get('code');
      if (!code) return;
      this.autoDone = true;
      this.handleCode(code);
    });
  }

  onScan(payload: string) {
    this.scanOpen.set(false);
    this.handleCode(payload);
  }

  /** بيقرا كود من QR (لينك أو كود مباشر) أو من خانة البحث */
  private handleCode(raw: string) {
    const text = (raw || '').trim();
    let code = text;
    const m = text.match(/[?&]code=([^&]+)/);
    if (m) code = decodeURIComponent(m[1]);
    else if (text.includes('/')) code = text.split('/').filter(Boolean).pop() ?? text;
    code = code.trim().toUpperCase();
    const member = this.db.members().find(
      (x) => x.code.toUpperCase() === code || x.phone === code || x.id === text,
    );
    if (!member) {
      this.toast.show('الكود ' + code + ' مش موجود — راجع الكارت أو ابحث بالاسم', 'err');
      this.q.set(code);
      return;
    }
    this.q.set(member.name);
    this.doCheck(member);
  }

  undoLast() {
    const id = this.lastCheckin();
    if (!id) return;
    this.db.undoCheckin(id);
    this.lastCheckin.set(null);
    this.outcome.set(null);
    this.toast.show('اتلغى تسجيل الحضور');
  }

  statusLabel(id: string) {
    const st = this.db.statusOf(id).state;
    return st === 'none' ? 'بدون اشتراك' : SUB_LABEL[st];
  }

  statusCls(id: string) {
    const st = this.db.statusOf(id).state;
    return { active: 'green', expiring: 'amber', frozen: 'blue', expired: 'red', finished: 'slate', upcoming: 'slate', none: 'slate' }[st];
  }

  canCheck(id: string) {
    const st = this.db.statusOf(id).state;
    return (st === 'active' || st === 'expiring') && !this.alreadyToday(id);
  }

  onType(v: string) {
    this.q.set(v);
    this.outcome.set(null);
  }

  enter() {
    const list = this.results();
    if (list.length === 1) this.doCheck(list[0]);
    else if (list.length > 1) this.toast.show('فيه أكتر من نتيجة — اختار العضو من القائمة', 'err');
  }

  async doCheck(m: Member) {
    if (this.alreadyToday(m.id)) {
      this.outcome.set({ ok: false, message: 'العضو ده مسجل حضور النهاردة الساعة ' + this.timeOf(m.id) + ' — مينفعش يتسجل مرتين في نفس اليوم', member: m });
      this.toast.show('حضور مكرر — مسجل بالفعل النهاردة', 'err');
      return;
    }
    if (this.busy().has(m.id)) return;
    this.busy.set(new Set(this.busy()).add(m.id));
    let r: { ok: boolean; message: string; sub?: any; checkinId?: string };
    try {
      r = await this.db.checkIn(m.id);
    } finally {
      const b = new Set(this.busy());
      b.delete(m.id);
      this.busy.set(b);
    }
    this.lastCheckin.set(r.ok ? (r.checkinId ?? null) : null);
    this.outcome.set({ ...r, member: m });
    if (r.ok) {
      this.toast.show('تم تسجيل حضور ' + m.name);
      this.q.set('');
    } else {
      this.toast.show(r.message, 'err');
    }
  }
}
