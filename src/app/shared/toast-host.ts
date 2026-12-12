import { Component, inject } from '@angular/core';
import { Toast } from '../core/toast';

@Component({
  selector: 'app-toast-host',
  template: `
    @if (toast.item(); as t) {
      <div class="toast" [class.ok]="t.type === 'ok'" [class.err]="t.type === 'err'">
        <span>{{ t.text }}</span>
        @if (t.actionLabel) {
          <button class="toast-action" (click)="toast.run()">{{ t.actionLabel }}</button>
        }
      </div>
    }
  `,
})
export class ToastHost {
  toast = inject(Toast);
}
