import { Component, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth';
import { Db } from '../core/store';
import { Backup } from '../core/backup/backup';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  template: `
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
          } @else {
            <router-outlet />
          }
        </main>
      </div>
    </div>
  `,
})
export class Shell {
  private auth = inject(Auth);
  db = inject(Db);
  private router = inject(Router);
  private backup = inject(Backup);

  open = signal(false);

  constructor() {
    // نسخة محلية تلقائية أول ما النظام يفتح، ومحاولة رفع أي نسخة معلّقة
    effect(() => { if (this.db.ready()) void this.backup.autoStart(); });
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

  async logout() {
    await this.auth.logout();
    this.router.navigate(['/login']);
  }
}
