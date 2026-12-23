import { Component, computed, input } from '@angular/core';

const PATHS: Record<string, string> = {
  home: 'M12 3 2 11h3v9h6v-6h2v6h6v-9h3L12 3Z',
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6l1-8Z',
  wrench: 'M21 6.5a5.5 5.5 0 0 1-7.4 5.2L6 19.3a2 2 0 1 1-2.8-2.8l7.6-7.6A5.5 5.5 0 0 1 17.5 3l-3 3 2.5 2.5 3-3c.6.9 1 2 1 3Z',
  print: 'M7 3h10v4H7V3Zm-3 6h16a1 1 0 0 1 1 1v6h-4v5H7v-5H3v-6a1 1 0 0 1 1-1Zm5 8h6v3H9v-3Z',
  dashboard: 'M3 3h8v8H3V3Zm10 0h8v5h-8V3ZM3 13h8v8H3v-8Zm10-3h8v11h-8V10Z',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1H2Zm14 0v-1a6 6 0 0 0-2.2-4.6A5 5 0 0 1 22 18v2h-6Z',
  card: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2H3V6Zm0 4h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8Zm3 6h5v2H6v-2Z',
  refresh: 'M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7Z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z',
  calendar: 'M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7Zm12 8v10H5V10h14Z',
  cash: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM2 5h20v14H2V5Zm2 2v10h16V7H4Z',
  chart: 'M4 20V10h4v10H4Zm6 0V4h4v16h-4Zm6 0v-7h4v7h-4Z',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm9 4-.2 2.1 2 1.6-2 3.4-2.4-.8a7 7 0 0 1-1.8 1l-.5 2.5h-4l-.5-2.5a7 7 0 0 1-1.8-1l-2.4.8-2-3.4 2-1.6L3 12l.2-2.1-2-1.6 2-3.4 2.4.8a7 7 0 0 1 1.8-1L8 2.2h4l.5 2.5a7 7 0 0 1 1.8 1l2.4-.8 2 3.4-2 1.6L21 12Z',
  logout: 'M10 3H4v18h6v-2H6V5h4V3Zm4.6 4.6L19 12l-4.4 4.4-1.4-1.4 2-2H10v-2h5.2l-2-2 1.4-1.4Z',
  menu: 'M3 6h18v2H3V6Zm0 5h18v2H3v-2Zm0 5h18v2H3v-2Z',
  close: 'M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3 1.4 1.4Z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z',
  search: 'M10 4a6 6 0 1 0 3.5 10.9l4.8 4.8 1.4-1.4-4.8-4.8A6 6 0 0 0 10 4Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z',
  edit: 'M4 16.5V20h3.5L18 9.5 14.5 6 4 16.5ZM20.7 6.3a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L15 4.5 18.5 8l2.2-1.7Z',
  trash: 'M9 3h6l1 2h4v2H4V5h4l1-2ZM6 8h12l-1 13H7L6 8Z',
  freeze: 'M11 2h2v6.2l4.4-2.5 1 1.7L14 10l4.4 2.6-1 1.7L13 11.8V18h-2v-6.2l-4.4 2.5-1-1.7L10 10 5.6 7.4l1-1.7L11 8.2V2Z',
  dumbbell: 'M2 9h3v6H2V9Zm4-2h3v10H6V7Zm4 3h4v4h-4v-4Zm5-3h3v10h-3V7Zm4 2h3v6h-3V9Z',
  phone: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.3.2 2.5.57 3.6a1 1 0 0 1-.25 1l-2.2 2.2Z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Zm-1 3v6l5 3 .9-1.6-4-2.4V7h-2Z',
  alert: 'M12 2 1 21h22L12 2Zm1 14h-2v2h2v-2Zm0-7h-2v5h2V9Z',
  user: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4 0-8 2-8 5v3h16v-3c0-3-4-5-8-5Z',
  trophy: 'M7 4h10v3a5 5 0 0 1-10 0V4ZM4 5h2v2a3 3 0 0 1-2-2Zm16 0h-2v2a3 3 0 0 0 2-2ZM11 13h2v4h3v3H8v-3h3v-4Z',
  arrow: 'M11 5 4 12l1.4 1.4L10 8.8V20h2V8.8l4.6 4.6L18 12l-7-7Z',
  cart: 'M7 4h-4v2h2.4l3.2 9.2A2 2 0 0 0 10.5 16H18v-2h-7.5L9.2 10H18l2-6H7Zm3 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm8 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  download: 'M11 3h2v8.2l3.3-3.3 1.4 1.4L12 15l-5.7-5.7 1.4-1.4L11 11.2V3ZM4 17h16v2H4v-2Z',
  shield: 'M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Zm0 2.2 6 2.2V11c0 4-2.6 7.4-6 8.8C8.6 18.4 6 15 6 11V6.4l6-2.2Z',
  bell: 'M12 2a6 6 0 0 0-6 6v4.6L4 16v2h16v-2l-2-3.4V8a6 6 0 0 0-6-6Zm0 20a3 3 0 0 0 3-3H9a3 3 0 0 0 3 3Z',
  upload: 'M11 21h2v-8.2l3.3 3.3 1.4-1.4L12 9l-5.7 5.7 1.4 1.4L11 12.8V21ZM4 3h16v2H4V3Z',
};

@Component({
  selector: 'app-icon',
  template: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path [attr.d]="d()" /></svg>`,
  styles: [`:host{display:inline-flex;width:1em;height:1em;flex:0 0 auto}svg{width:100%;height:100%}`],
  host: { '[style.font-size.px]': 'px()' },
})
export class Icon {
  name = input.required<string>();
  /** مقاس الأيقونة بالبكسل (اختياري) — من غيره بتاخد مقاس الخط حوالينها */
  size = input<number | string>('');
  d = computed(() => PATHS[this.name()] ?? PATHS['dashboard']);
  px = computed(() => {
    const n = Number(this.size());
    return n > 0 ? n : null;
  });
}
