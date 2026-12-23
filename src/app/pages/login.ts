import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { Icon } from '../shared/icon';
import { APP_BUILD } from '../core/version';

@Component({
  selector: 'app-login',
  imports: [FormsModule, Icon, RouterLink],
  template: `
    <div class="login-wrap">
      <section class="login-side">
        <div class="brand" style="padding:0">
          <div class="brand-logo"><app-icon name="dumbbell" style="width:22px;height:22px" /></div>
          <div>
            <b style="font-size:18px">نظام إدارة الجيم</b>
            <small>أعضاء واشتراكات وحضور وتقارير</small>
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
        <p style="font-size:12.5px;color:#94a3b8">إصدار {{ build }} · <a routerLink="/welcome" style="color:#fdba74;font-weight:700">عن النظام والأسعار</a></p>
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
          @if (!resetOpen()) {
            <button class="link" type="button" (click)="resetOpen.set(true)" style="margin-top:10px">نسيت كلمة المرور؟</button>
          } @else {
            <div class="field" style="margin-top:12px">
              <label for="re">إيميل الاسترجاع</label>
              <input id="re" name="re" [(ngModel)]="resetEmail" type="email" inputmode="email" autocomplete="email"
                     placeholder="الإيميل اللي سجّلته في الإعدادات" />
              <small class="sub" style="display:block;margin-top:6px">
                لو حسابك لسه باسم مستخدم بس ومفيش إيميل مسجّل، كلّم صاحب النظام وهو يرجّعهولك.
              </small>
              @if (resetMsg()) { <div class="err-msg">{{ resetMsg() }}</div> }
              <div style="display:flex;gap:8px;margin-top:8px">
                <button class="btn" type="button" (click)="sendReset()" [disabled]="busy()">ابعت رابط الاسترجاع</button>
                <button class="btn ghost" type="button" (click)="resetOpen.set(false); resetMsg.set('')">إلغاء</button>
              </div>
            </div>
          }
          <div class="demo-box">
            <b>محتاج حساب؟</b> كلّم مدير الجيم بتاعك — كل جيم ليه مستخدمينه وكلمات مروره لوحده.
            <div style="margin-top:10px">
              <a class="btn ghost block" routerLink="/demo">جرّب الديمو من غير حساب</a>
              <div class="tiny muted" style="margin-top:6px">
                الديمو بيفتح النظام ببيانات جاهزة في المتصفح، وتقدر تضيف وتعدّل براحتك — ومفيش أي حاجة بتتحفظ على السيرفر.
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  `,
})
export class LoginPage implements OnInit {
  private auth = inject(Auth);
  private router = inject(Router);

  readonly build = APP_BUILD;
  username = '';
  password = '';
  resetOpen = signal(false);
  resetEmail = '';
  resetMsg = signal('');
  error = signal('');
  busy = signal(false);

  async ngOnInit() {
    await this.auth.whenReady();
    // لينك الديمو القديم من البورتفوليو: /login?demo=1 → الديمو الكامل الجديد (من غير حساب)
    const demo = new URLSearchParams(location.search).get('demo');
    if (demo) {
      this.router.navigate(['/demo']);
      return;
    }
    if (this.auth.isLoggedIn()) {
      this.router.navigate(['/dashboard']);
      return;
    }
  }

  async sendReset() {
    const email = this.resetEmail.trim();
    this.resetMsg.set('');
    if (!email.includes('@')) { this.resetMsg.set('اكتب الإيميل كامل'); return; }
    this.busy.set(true);
    const ok = await this.auth.sendReset(email);
    this.busy.set(false);
    this.resetMsg.set(ok
      ? 'لو الإيميل ده مسجّل عندنا، رابط تعيين كلمة مرور جديدة وصلك على بريدك.'
      : 'مقدرتش أبعت الرابط — تأكد من الإيميل أو كلّم صاحب النظام.');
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
