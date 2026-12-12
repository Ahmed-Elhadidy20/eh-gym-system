import { Injectable, signal } from '@angular/core';

export interface ToastItem {
  text: string;
  type: 'ok' | 'err';
  actionLabel?: string;
  action?: () => void;
}

@Injectable({ providedIn: 'root' })
export class Toast {
  readonly item = signal<ToastItem | null>(null);
  private timer: ReturnType<typeof setTimeout> | null = null;

  show(text: string, type: 'ok' | 'err' = 'ok', opts?: { actionLabel?: string; action?: () => void; ms?: number }) {
    this.item.set({ text, type, actionLabel: opts?.actionLabel, action: opts?.action });
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.item.set(null), opts?.ms ?? (opts?.action ? 9000 : 3200));
  }

  /** رسالة نجاح مع زرار «تراجع» — بيرجع الإجراء اللي اتعمل */
  undo(text: string, action: () => void) {
    this.show(text, 'ok', { actionLabel: 'تراجع', action, ms: 10000 });
  }

  run() {
    const it = this.item();
    this.item.set(null);
    if (this.timer) clearTimeout(this.timer);
    it?.action?.();
  }

  hide() {
    if (this.timer) clearTimeout(this.timer);
    this.item.set(null);
  }
}
