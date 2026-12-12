import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import qrcode from 'qrcode-generator';

/** كارت QR للعضو — الكود بيفتح صفحة تسجيل الحضور مباشرة */
@Component({
  selector: 'app-member-qr',
  template: `<div class="qr-box" [innerHTML]="svg()"></div>`,
})
export class MemberQr {
  private san = inject(DomSanitizer);
  code = input.required<string>();

  url = computed(() => `${location.origin}/checkin?code=${encodeURIComponent(this.code())}`);

  svg = computed<SafeHtml>(() => {
    const qr = qrcode(0, 'M');
    qr.addData(this.url());
    qr.make();
    return this.san.bypassSecurityTrustHtml(qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true }));
  });
}
