import { Component, inject } from '@angular/core';
import { Auth } from '../core/auth';
import { Db } from '../core/store';
import { Trial } from '../core/trial';
import { TRIAL_DAYS, WHATSAPP_DISPLAY, waLink } from '../core/flags';
import { Icon } from '../shared/icon';

/**
 * شاشة بتقفل النظام لما التجربة تخلص: يكمّل على واتساب أو ياخد نسخة من بياناته.
 */
@Component({
  selector: 'app-trial-gate',
  imports: [Icon],
  template: `
    <div class="gate">
      <div class="card gate-card">
        <div class="card-body stack">
          <div class="ico"><app-icon name="clock" [size]="22" /></div>
          <h2>التجربة خلصت</h2>
          <p class="muted small">
            جيمك كان في تجربة {{ trial.days }} يوم. بياناتك كلها محفوظة زي ما هي — لو عايز تكمّل، كلّمنا على واتساب
            وبنسلّمك نفس الجيم ونفس الأعضاء والاشتراكات من غير أي إعادة إدخال.
          </p>
          <div class="row wrap" style="gap:8px;margin-top:6px">
            <a class="btn" [href]="trial.waContinue" target="_blank" rel="noopener">كمّل الاشتراك على واتساب</a>
            <a class="btn ghost" [href]="trial.waExtend" target="_blank" rel="noopener">اطلب نسخة من بياناتي</a>
          </div>
          <div class="tiny muted" style="margin-top:10px">
            التواصل المباشر: واتساب {{ phone }} — {{ gymName() }}
          </div>
          <button class="btn ghost sm" style="align-self:flex-start" (click)="logout()">خروج</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .gate{min-height:70vh;display:grid;place-items:center;padding:18px}
    .gate-card{max-width:520px;width:100%}
    .ico{width:44px;height:44px;border-radius:13px;background:#e6f5f3;color:#0f766e;display:grid;place-items:center}
    h2{font-size:20px}
  `],
})
export class TrialGate {
  trial = inject(Trial);
  private auth = inject(Auth);
  private db = inject(Db);
  phone = WHATSAPP_DISPLAY;
  waHelp = waLink(`مرحبًا أحمد، محتاج مساعدة في حساب التجربة (${TRIAL_DAYS} يوم) لنظام إدارة الجيم.`);

  gymName(): string { return this.db.settings().gymName || this.db.currentGym()?.name || 'جيمك'; }

  async logout() {
    await this.auth.logout();
    window.location.replace('/login');
  }
}
