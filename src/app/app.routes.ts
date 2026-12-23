import { Routes } from '@angular/router';
import { authGuard } from './core/guards';

export const routes: Routes = [
  { path: 'welcome', loadComponent: () => import('./pages/welcome').then((m) => m.WelcomePage), title: 'نظام إدارة الجيم' },
  { path: 'demo', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage), title: 'تسجيل الدخول | نظام إدارة الجيم' },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage), title: 'لوحة التحكم | نظام إدارة الجيم' },
      { path: 'members', loadComponent: () => import('./pages/members').then((m) => m.MembersPage), title: 'الأعضاء | نظام إدارة الجيم' },
      { path: 'checkin', loadComponent: () => import('./pages/checkin').then((m) => m.CheckinPage), title: 'تسجيل الحضور | نظام إدارة الجيم' },
      { path: 'subscriptions', loadComponent: () => import('./pages/subscriptions').then((m) => m.SubscriptionsPage), title: 'الاشتراكات | نظام إدارة الجيم' },
      { path: 'plans', loadComponent: () => import('./pages/plans').then((m) => m.PlansPage), title: 'الباقات | نظام إدارة الجيم' },
      { path: 'classes', loadComponent: () => import('./pages/classes').then((m) => m.ClassesPage), title: 'الحصص والمدربين | نظام إدارة الجيم' },
      { path: 'daily', loadComponent: () => import('./pages/daily').then((m) => m.DailyPage), title: 'تقرير اليوم | نظام إدارة الجيم' },
      { path: 'shop', loadComponent: () => import('./pages/shop').then((m) => m.ShopPage), title: 'المتجر | نظام إدارة الجيم' },
      { path: 'debts', loadComponent: () => import('./pages/debts').then((m) => m.DebtsPage), title: 'كشف الديون | نظام إدارة الجيم' },
      { path: 'reminders', loadComponent: () => import('./pages/reminders').then((m) => m.RemindersPage), title: 'تذكيرات واتساب | نظام إدارة الجيم' },
      { path: 'at-risk', loadComponent: () => import('./pages/at-risk').then((m) => m.AtRiskPage), title: 'أعضاء في خطر | نظام إدارة الجيم' },
      { path: 'expenses', loadComponent: () => import('./pages/expenses').then((m) => m.ExpensesPage), title: 'المصروفات | نظام إدارة الجيم' },
      { path: 'payments', loadComponent: () => import('./pages/payments').then((m) => m.PaymentsPage), title: 'المدفوعات | نظام إدارة الجيم' },
      { path: 'reports', loadComponent: () => import('./pages/reports').then((m) => m.ReportsPage), title: 'التقارير | نظام إدارة الجيم' },
      { path: 'settings', loadComponent: () => import('./pages/settings').then((m) => m.SettingsPage), title: 'الإعدادات | نظام إدارة الجيم' },
    ],
  },
  { path: '**', redirectTo: '' },
];
