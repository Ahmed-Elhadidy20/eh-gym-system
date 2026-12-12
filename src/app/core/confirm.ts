import { Injectable, signal } from '@angular/core';

export interface ConfirmState {
  text: string;
  title?: string;
  okLabel?: string;
  danger?: boolean;
  resolve: (v: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly state = signal<ConfirmState | null>(null);

  ask(text: string, opts?: { title?: string; okLabel?: string; danger?: boolean }): Promise<boolean> {
    return new Promise((resolve) => this.state.set({ text, ...opts, resolve }));
  }

  answer(v: boolean) {
    const s = this.state();
    this.state.set(null);
    s?.resolve(v);
  }
}
