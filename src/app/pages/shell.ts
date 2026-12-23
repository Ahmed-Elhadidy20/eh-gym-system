import { Component, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth';
import { Db } from '../core/store';
import { Backup } from '../core/backup/backup';
import { clearDemoSession } from '../core/demo';
import { Trial } from '../core/trial';
import { TRIAL_DAYS, waLink } from '../core/flags';
import { Icon } from '../shared/icon';
import { TrialGate } from './trial-gate';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, TrialGate],
  template: `
    @if (demo()) {
      <div class="demo-bar">
        <span class="tag">وضع تجريبي</span>
        <span class="txt">كل اللي بتعمله هنا بيتجرب ومش بيتحفظ — بيتشال أول ما تقفل الصفحة.</span>
        <a class="demo-link" [href]="waTrial" target="_blank" rel="noopener">اطلب حساب {{ days }} يوم</a>
        <button class="demo-exit" (click)="exitDemo()">خروج من الديمو</button>
      </div>
    }
    @if (!demo() && trial.isTrial() && !trial.expired()) {
      <div class="store-trial">
        <span class="tag ok">تجربة</span>
        <span class="txt">فاضل <b>{{ trial.daysLeft() }}</b> يوم في التجربة — لحد {{ trialUntilDate() }}</span>
        <a class="cta" [href]="waContinue" target="_blank" rel="noopener">كمّل الاشتراك</a>
      </div>
    }
    <div class="app">
      <aside class="sidebar" [class.open]="open()">
        <div class="brand">
          <div class="brand-logo"><app-icon name="dumbbell" style="width:22px;height:22px" /></div>
          <div>
            <b>{{ gymName() }}</b>
            <small>نظام إدارة الجيم</small>
          </div>
        </div>
        <nav class="nav" (click)="open.set(false)">
          @for (item of nav; track item.path) {
            <a [routerLink]="item.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
              <app-icon [name]="item.icon" />
              <span>{{ item.label }}</span>
              @if (badge(item.path); as n) { <b class="nav-badge">{{ n }}</b> }
            </a>
          }
        </nav>
        <div class="sidebar-foot">
          <div class="user-box">
            <div class="avatar">{{ initial() }}</div>
            <div>
              <b>{{ user()?.name }}</b>
              <small>{{ roleLabel() }}</small>
            </div>
          </div>
          <button class="logout" (click)="logout()"><app-icon name="logout" style="width:16px;height:16px" /> خروج</button>
        </div>
      </aside>
      @if (open()) { <div class="backdrop" (click)="open.set(false)"></div> }
      <div class="main">
        <header class="topbar">
          <button class="icon-btn menu-btn" (click)="open.set(true)" aria-label="القائمة"><app-icon name="menu" /></button>
          <h1>{{ title() }}</h1>
          <div class="spacer"></div>
          <a class="btn sm" routerLink="/checkin"><app-icon name="check" /> تسجيل حضور</a>
          <div class="avatar sm" style="background:#0f172a;color:#fff">{{ initial() }}</div>
        </header>
        <main class="content">
          @if (db.noGym()) {
            <div class="empty" style="padding-top:80px">
              <b>حسابك مش مربوط بأي جيم</b>
              كلّم مدير الجيم عشان يضيفك. تقدر تغيّر كلمة المرور بتاعتك من الإعدادات.
            </div>
          } @else if (!db.ready()) {
            <div class="empty" style="padding-top:80px"><b>جاري تحميل البيانات...</b>لحظة واحدة</div>
          } @else if (trial.blocked()) {
            <app-trial-gate />
          } @else {
            <router-outlet />
          }
        </main>
      </div>
    </div>
  `,
  styles: [`
    .demo-bar{position:sticky;top:0;z-index:45;display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#0f172a;color:#e2e8f0;padding:7px 14px;font-size:12px}
    .demo-bar .tag{background:#f59e0b;color:#111827;font-weight:800;padding:2px 9px;border-radius:999px;font-size:11px}
    .demo-bar .txt{flex:1;min-width:180px;line-height:1.5}
    .demo-bar .demo-link{background:#14b8a6;color:#04211f;font-weight:800;padding:4px 10px;border-radius:9px;white-space:nowrap}
    .demo-bar .demo-exit{background:transparent;color:#cbd5e1;border:1px solid rgba(255,255,255,.3);border-radius:9px;padding:4px 10px;font-weight:700;cursor:pointer;white-space:nowrap}
    .demo-bar .demo-exit:hover{background:rgba(255,255,255,.08);color:#fff}
    .store-trial{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#ecfdf5;border-bottom:1px solid #a7f3d0;color:#065f46;padding:7px 14px;font-size:12px}
    .store-trial .tag{background:#0f766e;color:#fff;font-weight:800;padding:2px 9px;border-radius:999px;font-size:11px}
    .store-trial .txt{flex:1;min-width:160px}
    .store-trial .cta{background:#0f766e;color:#fff;font-weight:800;padding:4px 10px;border-radius:9px;white-space:nowrap}
    @media(max-width:980px){.demo-bar{padding:6px 10px;font-size:11.5px;gap:6px}.demo-bar .txt{min-width:120px}}
    @media(max-width:560px){.demo-bar .txt{display:none}.demo-bar{gap:6px;justify-content:space-between}.demo-bar .demo-link,.demo-bar .demo-exit{font-size:11px;padding:4px 8px}}
  `],
})
export class Shell {
  private auth = inject(Auth);
  db = inject(Db);
  trial = inject(Trial);
  private router = inject(Router);
  private backup = inject(Backup);

  open = signal(false);

  demo = () => this.db.demo;
  days = TRIAL_DAYS;
  waTrial = waLink(`مرحبًا أحمد، عايز حساب تجربة ${TRIAL_DAYS} يوم لنظام إدارة الجيم. اسم الجيم: … والمحافظة: …`);
  waContinue = waLink('مرحبًا أحمد، عايز أكمّل نظام إدارة الجيم بعد التجربة.');
  trialUntilDate = computed(() => {
    const end = this.db.currentGym()?.trialEndsAt;
    if (!end) return '';
    return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(end));
  });

  constructor() {
    // نسخة محلية تلقائية أول ما النظام يفتح، ومحاولة رفع أي نسخة معلّقة — مش في الديمو
    effect(() => { if (this.db.ready() && !this.db.demo) void this.backup.autoStart(); });
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) { this.url.set(e.urlAfterRedirects); this.open.set(false); }
    });
  }
  user = this.auth.user;
  gymName = computed(() => this.db.settings().gymName || this.db.currentGym()?.name || 'نظام إدارة الجيم');
  initial = computed(() => (this.user()?.name ?? '؟').trim().charAt(0));
  roleLabel = computed(() => {
    if (this.auth.isOwner()) return 'صاحب النظام';
    const r = this.auth.role();
    return r === 'admin' ? 'مدير الجيم' : r === 'reception' ? 'استقبال' : r === 'cashier' ? 'كاشير' : 'عرض تجريبي (قراءة فقط)';
  });
  /** عنوان الصفحة الحالي — بيتحدّث مع كل تنقّل (router.url مش signal) */
  private url = signal(this.router.url);
  title = computed(() => {
    const path = this.url().split('?')[0];
    const item = this.nav.find((n) => path === n.path || path.startsWith(n.path + '/'));
    return item?.label ?? 'لوحة التحكم';
  });

  nav = [
    { path: '/dashboard', label: 'لوحة التحكم', icon: 'dashboard' },
    { path: '/members', label: 'الأعضاء', icon: 'users' },
    { path: '/checkin', label: 'تسجيل الحضور', icon: 'check' },
    { path: '/subscriptions', label: 'الاشتراكات', icon: 'refresh' },
    { path: '/plans', label: 'الباقات', icon: 'card' },
    { path: '/classes', label: 'الحصص والمدربين', icon: 'calendar' },
    { path: '/payments', label: 'المدفوعات', icon: 'cash' },
    { path: '/expenses', label: 'المصروفات', icon: 'card' },
    { path: '/debts', label: 'كشف الديون', icon: 'cash' },
    { path: '/daily', label: 'تقرير اليوم', icon: 'chart' },
    { path: '/shop', label: 'المتجر', icon: 'card' },
    { path: '/reminders', label: 'تذكيرات واتساب', icon: 'phone' },
    { path: '/at-risk', label: 'أعضاء في خطر', icon: 'alert' },
    { path: '/reports', label: 'التقارير', icon: 'chart' },
    { path: '/settings', label: 'الإعدادات', icon: 'settings' },
  ];

  badge(path: string): number | null {
    if (path === '/reminders') { const n = this.db.pendingReminderCount(); return n || null; }
    if (path === '/at-risk') { const n = this.db.atRisk().length; return n || null; }
    if (path === '/debts') { const n = this.db.debts().length; return n || null; }
    return null;
  }

  exitDemo() {
    clearDemoSession();
    window.location.replace('/welcome');
  }

  async logout() {
    const wasDemo = this.db.demo;
    await this.auth.logout();
    if (wasDemo) { window.location.replace('/welcome'); return; }
    this.router.navigate(['/login']);
  }
}
