import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../core/auth';
import { Db } from '../core/store';
import { Icon } from '../shared/icon';
import { APP_BUILD } from '../core/version';

@Component({
  selector: 'app-login',
  imports: [FormsModule, Icon],
  template: `
    <div class="login-wrap">
      <section class="login-side">
        <div class="brand" style="padding:0">
          <div class="brand-logo"><app-icon name="dumbbell" style="width:22px;height:22px" /></div>
          <div>
            <b style="font-size:18px">{{ gymName() }}</b>
            <small>نظام إدارة الجيم</small>
          </div>
        </div>
        <div style="position:relative;z-index:2">
          <h2>كل الجيم في شاشة واحدة</h2>
          <p>أعضاء واشتراكات، حضور بالكود، تجديد وتنبيه قبل الانتهاء، حصص ومدربين، ومدفوعات وتقارير.</p>
          <div class="login-feats">
            <div class="login-feat"><span>✓</span> تسجيل حضور سريع بالاسم أو الموبايل أو كود العضو</div>
            <div class="login-feat"><span>✓</span> تنبيه تلقائي للاشتراكات اللي هتنتهي خلال ٧ أيام</div>
            <div class="login-feat"><span>✓</span> تجديد وتجميد الاشتراك وحساب المتبقي</div>
            <div class="login-feat"><span>✓</span> تقارير إيرادات وحضور وأكثر الباقات مبيعًا</div>
          </div>
        </div>
        <p style="font-size:12.5px;color:#94a3b8">نسخة تجريبية — البيانات محفوظة على Firebase بحساب مستخدم · إصدار {{ build }}</p>
      </section>

      <section class="login-main">
        <div class="login-card">
          <h2>تسجيل الدخول</h2>
          <p class="sub">ادخل بحسابك للوصول للنظام</p>
          <form (ngSubmit)="submit()">
            <div class="field">
              <label for="u">اسم المستخدم</label>
              <input id="u" name="u" [(ngModel)]="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="اسم المستخدم" />
            </div>
            <div class="field">
              <label for="p">كلمة المرور</label>
              <input id="p" name="p" type="password" [(ngModel)]="password" autocomplete="current-password" placeholder="••••" />
            </div>
            @if (error()) { <div class="err-msg">{{ error() }}</div> }
            <button class="btn" type="submit" style="padding:12px" [disabled]="busy()">{{ busy() ? 'جاري الدخول...' : 'دخول' }}</button>
          </form>
          <div class="demo-box">
            <b>محتاج حساب؟</b> كلّم صاحب الجيم — الحسابات بتتعمل من صفحة الإعدادات.
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LoginPage implements OnInit {
  private auth = inject(Auth);
  private router = inject(Router);
  private db = inject(Db);

  gymName = () => this.db.settings().gymName;
  readonly build = APP_BUILD;
  username = '';
  password = '';
  error = signal('');
  busy = signal(false);

  async ngOnInit() {
    await this.auth.whenReady();
    if (this.auth.isLoggedIn()) this.router.navigate(['/dashboard']);
  }

  async submit() {
    if (this.busy()) return;
    if (!this.username.trim() || !this.password) {
      this.error.set('اكتب اسم المستخدم وكلمة المرور');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    const ok = await this.auth.login(this.username, this.password);
    this.busy.set(false);
    if (ok) this.router.navigate(['/dashboard']);
    else this.error.set('اسم المستخدم أو كلمة المرور غلط');
  }
}
