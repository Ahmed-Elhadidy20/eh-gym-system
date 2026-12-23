import { computed, inject, Injectable } from '@angular/core';
import { Db } from './store';
import { FLAGS, TRIAL_DAYS, waLink } from './flags';

/**
 * حساب التجربة: 14 يوم بتتطلب على واتساب، وبيتفتح للعميل جيم حقيقي على النسخة اللايف.
 * - `trialEndsAt` على مستند الجيم هو آخر يوم في التجربة.
 * - بعد آخر يوم، النظام بيقفل الشاشات ويطلب منه يكمّل أو ياخد بياناته.
 * - التجربة على مستوى الجيم مش المستخدم: كل مستخدمين الجيم بيشوفوا نفس العدّاد.
 */
@Injectable({ providedIn: 'root' })
export class Trial {
  private db = inject(Db);

  /** الجيم جيم تجربة؟ */
  readonly isTrial = computed(() => !!this.db.currentGym()?.trialEndsAt);

  /** فاضل كام يوم (بيتقصّ لصفر) */
  readonly daysLeft = computed(() => {
    const end = this.db.currentGym()?.trialEndsAt;
    if (!end) return null;
    const ms = Date.parse(end) - Date.now();
    return Math.max(0, Math.ceil(ms / 86400000));
  });

  readonly expired = computed(() => {
    if (!this.isTrial()) return false;
    return this.daysLeft() === 0;
  });

  /** ربط الدرايف مطلوب قبل أي شغل — بيتفعّل بس لما الفلاج يتفتح */
  readonly needsDrive = computed(() => {
    if (!FLAGS.driveLink) return false;
    return false;
  });

  /** الشاشات مقفولة؟ */
  readonly blocked = computed(() => this.expired() || this.needsDrive());

  readonly waContinue = waLink('مرحبًا أحمد، عايز أكمّل نظام إدارة الجيم بعد التجربة.');
  readonly waExtend = waLink('مرحبًا أحمد، التجربة خلصت وعايز أعرف خطوات التكميل أو آخد نسخة من بياناتي.');
  readonly days = TRIAL_DAYS;
}
