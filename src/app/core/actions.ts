import { inject, Injectable } from '@angular/core';
import { Confirm } from './confirm';
import { Subscription } from './models';
import { Db } from './store';
import { Toast } from './toast';
import { fmtDate } from './util';

/** خطوات مشتركة بين الشاشات: تجميد/إلغاء تجميد بتأكيد وتراجع */
@Injectable({ providedIn: 'root' })
export class SubActions {
  private db = inject(Db);
  private confirm = inject(Confirm);
  private toast = inject(Toast);

  /** نسخة من الحقول اللي التجميد بيغيّرها، عشان «تراجع» يرجّعها زي ما كانت */
  snapshot(sub: Subscription) {
    return {
      frozenUntil: sub.frozenUntil ?? null,
      frozenFrom: sub.frozenFrom ?? null,
      originalEnd: sub.originalEnd ?? null,
      frozenReason: sub.frozenReason ?? '',
      freezeCount: sub.freezeCount ?? 0,
      endDate: sub.endDate,
    };
  }

  async unfreeze(subId: string) {
    const sub = this.db.subscriptions().find((s) => s.id === subId);
    if (!sub) return;
    const target = sub.originalEnd ?? sub.endDate;
    const ok = await this.confirm.ask(
      'إلغاء تجميد الاشتراك؟\nتاريخ النهاية هيرجع من ' + fmtDate(sub.endDate) + ' لـ ' + fmtDate(target) + '.',
      { title: 'إلغاء التجميد', okLabel: 'نعم، الغِ التجميد', danger: false },
    );
    if (!ok) return;
    const prev = this.snapshot(sub);
    const r = this.db.unfreeze(subId);
    if (!r.ok) { this.toast.show(r.message, 'err'); return; }
    this.toast.undo(r.message, () => this.db.restoreSub(subId, prev));
  }
}
