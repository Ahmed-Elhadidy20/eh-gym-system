import { Component, inject } from '@angular/core';
import { Confirm } from '../core/confirm';

@Component({
  selector: 'app-confirm-host',
  template: `
    @if (confirm.state(); as s) {
      <div class="overlay" style="z-index:300" (click)="confirm.answer(false)">
        <div class="modal" style="max-width:440px" (click)="$event.stopPropagation()">
          <div class="modal-head"><h3>{{ s.title || 'تأكيد العملية' }}</h3></div>
          <div class="modal-body"><p style="line-height:1.9;white-space:pre-line">{{ s.text }}</p></div>
          <div class="modal-foot">
            <button class="btn" [class.danger]="s.danger !== false" (click)="confirm.answer(true)">{{ s.okLabel || 'نعم، متأكد' }}</button>
            <button class="btn ghost" (click)="confirm.answer(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmHost {
  confirm = inject(Confirm);
}
