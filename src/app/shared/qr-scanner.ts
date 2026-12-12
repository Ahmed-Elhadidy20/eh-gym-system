import { Component, OnDestroy, output, signal } from '@angular/core';
import jsQR from 'jsqr';
import { Icon } from './icon';

/** مسح QR بكاميرا الموبايل — بيقرأ كود العضو ويسجّل الحضور */
@Component({
  selector: 'app-qr-scanner',
  imports: [Icon],
  template: `
    <div class="overlay" (click)="close()">
      <div class="modal" style="max-width:460px" (click)="$event.stopPropagation()">
        <div class="modal-head">
          <h3>مسح QR</h3>
          <button class="icon-btn" (click)="close()"><app-icon name="close" /></button>
        </div>
        <div class="modal-body">
          <div class="qr-frame">
            <video #video playsinline muted autoplay></video>
            <div class="qr-frame-line"></div>
          </div>
          <p class="cell-sub" style="margin-top:10px;line-height:1.8">
            وجّه الكاميرا على كود العضو. لو الكاميرا مش شغالة، اكتب الكود في خانة البحث فوق.
          </p>
          @if (error()) { <div class="err-msg">{{ error() }}</div> }
        </div>
        <div class="modal-foot">
          <button class="btn ghost" (click)="close()">إغلاق</button>
        </div>
      </div>
    </div>
  `,
})
export class QrScanner implements OnDestroy {
  detected = output<string>();
  closed = output<void>();
  error = signal('');
  private stream: MediaStream | null = null;
  private raf = 0;
  private canvas = document.createElement('canvas');

  constructor() {
    queueMicrotask(() => this.start());
  }

  private async start() {
    const video = document.querySelector('app-qr-scanner video') as HTMLVideoElement | null;
    if (!video) return;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = this.stream;
      await video.play();
      this.tick(video);
    } catch {
      this.error.set('مش قادرين نفتح الكاميرا — لازم إذن الكاميرا واتصال HTTPS. استخدم خانة البحث أو كارت QR بالكاميرا العادية.');
    }
  }

  private tick(video: HTMLVideoElement) {
    const loop = () => {
      if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth) {
        this.canvas.width = video.videoWidth;
        this.canvas.height = video.videoHeight;
        const ctx = this.canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, this.canvas.width, this.canvas.height);
          const img = ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
          const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (code?.data) {
            this.detected.emit(code.data);
            this.stop();
            return;
          }
        }
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private stop() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  close() {
    this.stop();
    this.closed.emit();
  }

  ngOnDestroy() { this.stop(); }
}
