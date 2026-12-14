import { Component, inject, signal } from '@angular/core';
import { Backup, BackupFile } from './backup';
import { Db } from '../store';
import { Confirm } from '../confirm';
import { Toast } from '../toast';
import { Icon } from '../../shared/icon';

/**
 * كارت النسخ الاحتياطي — موديول محمول بين الأنظمة:
 * نسخة محلية على الجهاز دايمًا + نسخة على Google Drive (appDataFolder) لو دخل بجوجل.
 */
@Component({
  selector: 'app-backup-card',
  imports: [Icon],
  template: `
    <div class="card">
      <div class="card-head"><h3>النسخ الاحتياطي</h3></div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:10px">
        <div class="backup-row">
          <span class="cell-sub">نسخة على الجهاز</span>
          <b>{{ backup.lastLocalAt() ? when(backup.lastLocalAt()) : 'لسه مفيش' }}</b>
        </div>
        <div class="backup-row">
          <span class="cell-sub">نسخة على درايف</span>
          <b>{{ backup.lastDriveAt() ? when(backup.lastDriveAt()) : 'لسه مفيش' }}</b>
        </div>

        @if (!backup.googleUser()) {
          <button class="btn ghost" [disabled]="backup.busy()" (click)="connect()">
            <app-icon name="users" style="width:16px;height:16px" /> سجّل بجوجل للنسخ على درايف
          </button>
          <p class="cell-sub">النسخة المحلية شغالة من غير نت ومن غير حساب. لو سجلت بجوجل، النسخة بتطلع على درايف بتاعك في مساحة التطبيق (مش بتزحم ملفاتك) وترجع لوحدها على أي جهاز.</p>
        } @else {
          <div class="backup-row">
            <span class="cell-sub">حساب جوجل</span>
            <b dir="ltr">{{ backup.googleUser()?.email }}</b>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn sm ghost" [disabled]="backup.busy()" (click)="pullDrive()">استرجع من درايف</button>
            <button class="btn sm ghost" (click)="disconnect()">افصل الحساب</button>
          </div>
        }

        <button class="btn" [disabled]="backup.busy()" (click)="backupNow()">
          {{ backup.busy() ? 'جاري النسخ...' : 'اعمل نسخة دلوقتي' }}
        </button>
        <label class="btn ghost" style="cursor:pointer">
          استرجاع من ملف
          <input type="file" accept="application/json" style="display:none" (change)="restoreFile($event)" />
        </label>
        @if (backup.message()) { <p class="cell-sub" style="color:#b45309">{{ backup.message() }}</p> }
        @if (backup.meta().pendingUpload) { <p class="cell-sub">فيه نسخة مستنية تطلع على درايف أول ما النت يرجع.</p> }
      </div>
    </div>
  `,
})
export class BackupCard {
  backup = inject(Backup);
  private db = inject(Db);
  private confirm = inject(Confirm);
  private toast = inject(Toast);
  private asking = signal(false);

  when(iso: string): string {
    try {
      const d = new Date(iso);
      return d.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
    } catch { return iso; }
  }

  async connect() {
    const ok = await this.backup.signInGoogle();
    if (ok) {
      this.toast.show('اتوصل بحساب جوجل');
      await this.backup.uploadDrive();
    } else if (this.backup.message()) {
      this.toast.show(this.backup.message(), 'err');
    }
  }

  async disconnect() {
    await this.backup.signOutGoogle();
    this.toast.show('اتفصل حساب جوجل');
  }

  async backupNow() {
    await this.backup.backupNow();
    this.toast.show(this.backup.message() || 'اتعملت النسخة');
  }

  async pullDrive() {
    const file = await this.backup.peekDrive();
    if (!file) { this.toast.show('مفيش نسخة على درايف لسه', 'err'); return; }
    const ok = await this.confirm.ask(
      `فيه نسخة على درايف بتاريخ ${this.when(file.exportedAt)} (${file.counts?.['members'] ?? 0} عضو).\nالاسترجاع هيمسح البيانات الحالية ويحل محلها النسخة دي. متأكد؟`,
      { title: 'استرجاع من درايف', okLabel: 'نعم، استرجع' },
    );
    if (!ok) return;
    const done = await this.backup.restore(file, true);
    this.toast.show(done ? 'تم الاسترجاع من درايف' : 'مش قادر أسترجع', done ? 'ok' : 'err');
  }

  restoreFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    f.text().then(async (txt) => {
      let parsed: BackupFile;
      try { parsed = JSON.parse(txt) as BackupFile; } catch { this.toast.show('الملف مش JSON صالح', 'err'); return; }
      const ok = await this.confirm.ask(
        `الاسترجاع هيمسح البيانات الحالية ويحل محلها محتوى الملف (${parsed.counts?.['members'] ?? 0} عضو). متأكد؟`,
        { title: 'استرجاع من ملف', okLabel: 'نعم، استرجع' },
      );
      if (!ok) { input.value = ''; return; }
      const done = await this.backup.restore(parsed, true);
      this.toast.show(done ? 'تم الاسترجاع' : 'الملف مش صالح', done ? 'ok' : 'err');
      input.value = '';
    });
  }
}
