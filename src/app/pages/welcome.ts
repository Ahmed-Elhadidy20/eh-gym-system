import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * صفحة هبوط عامة (من غير تسجيل دخول) — نفس ترتيب وشكل صفحة هبوط الكاشير:
 * عنوان ومميزات، خطط وأسعار، أزرار واتساب لكل خطة، ملاحظة التجربة،
 * أسئلة شائعة، خطوات البداية، والتواصل.
 */
@Component({
  selector: 'app-welcome',
  imports: [RouterLink],
  template: `
    <div class="landing" dir="rtl">
      <section class="hero">
        <div class="brand"><span class="logo">🏋️</span> <b>نظام إدارة الجيم</b></div>
        <h1>أعضاء واشتراكات وحضور وفلوس جيمك في مكان واحد</h1>
        <p>
          اشتراكات وتجديد، حضور بكارت QR، مدفوعات وتقسيط ورصيد مستحق، تجميد وتذكيرات،
          مخزن وحصص ومدربين، وتقرير يومي لصاحب الجيم — من الموبايل أو الكمبيوتر.
        </p>
        <div class="cta">
          <a class="btn primary" [href]="wa('عايز أطلب تجربة لنظام إدارة الجيم')" target="_blank" rel="noopener">اطلب تجربة على واتساب</a>
          <a class="btn ghost" routerLink="/login">دخول النظام</a>
        </div>
      </section>

      <section class="features">
        @for (f of features; track f.t) {
          <div class="feature">
            <div class="ico">{{ f.i }}</div>
            <b>{{ f.t }}</b>
            <p>{{ f.d }}</p>
          </div>
        }
      </section>

      <section class="pricing">
        <h2>الأسعار</h2>
        <div class="plans">
          @for (p of plans; track p.name) {
            <div class="plan" [class.hot]="p.hot">
              @if (p.hot) { <div class="badge">الأكثر اختياراً</div> }
              <b class="name">{{ p.name }}</b>
              <div class="price">{{ p.monthly }} <small>ج.م / شهرياً</small></div>
              <div class="install">تركيب {{ p.install }} ج.م مرة واحدة</div>
              <ul>
                @for (x of p.items; track x) { <li>{{ x }}</li> }
              </ul>
              <a class="btn primary full" [href]="wa('عايز أطلب خطة ' + p.name + ' لنظام إدارة الجيم')" target="_blank" rel="noopener">اطلب الخطة</a>
            </div>
          }
        </div>
        <p class="trial">تجربة 14 يوم قبل الاشتراك — والاشتراك السنوي بيحسب السنة بعشر شهور.</p>
      </section>

      <section class="faq">
        <h2>أسئلة شائعة</h2>
        <div class="qa-list">
          @for (q of faq; track q.q) {
            <div class="qa">
              <b>{{ q.q }}</b>
              <p>{{ q.a }}</p>
            </div>
          }
        </div>
      </section>

      <section class="steps">
        <h2>خطوات البداية</h2>
        <div class="steps-row">
          @for (s of steps; track s.t; let i = $index) {
            <div class="step">
              <span class="num">{{ i + 1 }}</span>
              <b>{{ s.t }}</b>
              <p>{{ s.d }}</p>
            </div>
          }
        </div>
      </section>

      <section class="contact">
        <h2>تواصل معنا</h2>
        <div class="contact-row">
          <div><small>الهاتف</small><b dir="ltr">01000412617</b></div>
          <div><small>واتساب</small><a [href]="wa('عايز أستفسر عن نظام إدارة الجيم')" target="_blank" rel="noopener" dir="ltr">01000412617</a></div>
          <div><small>العنوان</small><b>بلقاس، الدقهلية</b></div>
        </div>
      </section>

      <footer class="foot">© 2026 نظام إدارة الجيم — كل الحقوق محفوظة.</footer>
    </div>
  `,
  styles: [`
    .landing { min-height: 100vh; background: #f4f6fb; color: #1e293b; padding: 0 10px 24px; }
    .hero { text-align: center; padding: 34px 10px 26px; max-width: 860px; margin: 0 auto; }
    .brand { display: inline-flex; align-items: center; gap: 8px; color: #64748b; font-size: 13.5px; margin-bottom: 14px; }
    .brand .logo { font-size: 20px; }
    .hero h1 { font-size: 30px; line-height: 1.45; margin: 0 0 12px; color: #f97316; font-weight: 800; }
    .hero p { color: #475569; font-size: 15px; line-height: 1.9; margin: 0 auto 20px; max-width: 680px; }
    .cta { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
    .btn { display: inline-block; padding: 12px 22px; border-radius: 12px; font-weight: 700; font-size: 14.5px; text-decoration: none; border: 1px solid transparent; }
    .btn.primary { background: #f97316; color: #fff; box-shadow: 0 6px 18px rgba(249,115,22,.22); }
    .btn.ghost { background: #fff; color: #334155; border-color: #e2e8f0; }
    .btn.full { display: block; text-align: center; margin-top: auto; }
    .features { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; max-width: 980px; margin: 0 auto 34px; }
    .feature { background: #fff; border-radius: 16px; padding: 18px; box-shadow: 0 2px 10px rgba(15,23,42,.05); text-align: center; }
    .feature .ico { font-size: 26px; margin-bottom: 6px; }
    .feature b { display: block; font-size: 15px; margin-bottom: 6px; }
    .feature p { margin: 0; color: #64748b; font-size: 13px; line-height: 1.85; }
    .pricing h2, .faq h2, .steps h2, .contact h2 { text-align: center; font-size: 22px; margin: 0 0 18px; }
    .plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 14px; max-width: 980px; margin: 0 auto; }
    .plan { background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 2px 10px rgba(15,23,42,.05); display: flex; flex-direction: column; position: relative; border: 1px solid #eef2f7; }
    .plan.hot { border-color: #f97316; box-shadow: 0 10px 26px rgba(249,115,22,.14); }
    .badge { position: absolute; top: -11px; inset-inline-start: 16px; background: #f97316; color: #fff; font-size: 11.5px; font-weight: 700; padding: 3px 10px; border-radius: 999px; }
    .plan .name { font-size: 17px; }
    .plan .price { font-size: 26px; font-weight: 800; color: #f97316; margin: 6px 0 2px; }
    .plan .price small { font-size: 12.5px; font-weight: 600; color: #64748b; }
    .plan .install { font-size: 12.5px; color: #64748b; margin-bottom: 10px; }
    .plan ul { margin: 0 0 16px; padding-inline-start: 18px; color: #475569; font-size: 13px; line-height: 2; }
    .trial { text-align: center; color: #475569; font-size: 13.5px; margin: 18px auto 0; max-width: 640px; line-height: 1.9; }
    .faq, .steps { max-width: 980px; margin: 34px auto 0; }
    .qa-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; }
    .qa { background: #fff; border-radius: 14px; padding: 16px; box-shadow: 0 2px 10px rgba(15,23,42,.05); }
    .qa b { display: block; font-size: 14px; margin-bottom: 6px; }
    .qa p { margin: 0; color: #64748b; font-size: 13px; line-height: 1.85; }
    .steps-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
    .step { background: #fff; border-radius: 14px; padding: 16px; box-shadow: 0 2px 10px rgba(15,23,42,.05); }
    .step .num { display: inline-flex; width: 26px; height: 26px; border-radius: 50%; background: #fff7ed; color: #f97316; font-weight: 800; align-items: center; justify-content: center; margin-bottom: 8px; }
    .step b { display: block; font-size: 14px; margin-bottom: 4px; }
    .step p { margin: 0; color: #64748b; font-size: 13px; line-height: 1.85; }
    .contact { max-width: 980px; margin: 34px auto 0; }
    .contact-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
    .contact-row > div { background: #fff; border-radius: 14px; padding: 14px 16px; box-shadow: 0 2px 10px rgba(15,23,42,.05); }
    .contact-row small { display: block; color: #94a3b8; font-size: 12px; margin-bottom: 4px; }
    .contact-row b, .contact-row a { font-size: 14.5px; color: #1e293b; text-decoration: none; }
    .foot { text-align: center; color: #94a3b8; font-size: 12.5px; margin-top: 28px; }
    @media (max-width: 480px) {
      .hero h1 { font-size: 24px; }
      .hero p { font-size: 14px; }
      .cta .btn { flex: 1 1 100%; }
    }
  `],
})
export class WelcomePage {
  wa(text: string): string {
    return 'https://wa.me/201000412617?text=' + encodeURIComponent(text);
  }

  features = [
    { i: '👥', t: 'أعضاء واشتراكات', d: 'ملف لكل عضو، اشتراك بتواريخه، تجديد، وكارت QR للعضوية.' },
    { i: '✅', t: 'حضور دقيق', d: 'تسجيل بكود QR أو بحث بالاسم، ومنع تسجيل نفس العضو مرتين في اليوم.' },
    { i: '💵', t: 'مدفوعات وديون', d: 'دفعة كاملة أو مقسّمة، رصيد مستحق، أعمار ديون، وإيصال للطباعة أو واتساب.' },
    { i: '⏸️', t: 'تجميد وتذكيرات', d: 'تجميد بمدة وسبب مع تراجع، وتنبيه للعضو اللي لسه محضرش.' },
    { i: '📈', t: 'تقارير', d: 'تقرير يومي وإيرادات، اشتراكات بتخلص، وحساب مستحقات المدربين.' },
    { i: '🔐', t: 'صلاحيات ونسخ احتياطي', d: 'كل مستخدم بصلاحياته (مدير/استقبال/مدرب)، وأكثر من جيم لحساب واحد.' },
  ];

  plans = [
    {
      name: 'أساسي', hot: false, monthly: '300', install: '1500',
      items: ['لحد 150 عضو', 'أعضاء واشتراكات وحضور ودفعات', 'تقارير أساسية', 'تدريب بسيط على التليفون ودعم عادي'],
    },
    {
      name: 'متوسط', hot: true, monthly: '550', install: '2500',
      items: ['لحد 400 عضو', 'كل اللي في الأساسي', 'تجميد وتذكيرات واتساب وإيصالات', 'تقسيط ورصيد مستحق وصلاحيات', 'نسخ احتياطي'],
    },
    {
      name: 'كامل', hot: false, monthly: '850', install: '4000',
      items: ['بالفروع', 'كل اللي في المتوسط', 'فروع متعددة وتقارير متقدمة', 'جرد وديون متقدمة', 'تركيب وتدريب حضوري ودعم أولوية'],
    },
  ];

  faq = [
    { q: 'البيانات بتتخزن فين؟', a: 'على سيرفر سحابي (Firebase من جوجل) بحساب دخول لكل مستخدم، وبيانات كل جيم منفصلة عن التاني.' },
    { q: 'ينفع من الموبايل؟', a: 'أيوه، النظام بيشتغل من متصفح الموبايل أو الكمبيوتر من غير ما تنزّل تطبيق.' },
    { q: 'رسايل الواتساب بتتبعت لوحدها؟', a: 'لأ. النظام بيجهّز نص الرسالة ويفتح واتساب، والإرسال بضغطة منك — مفيش إرسال تلقائي.' },
    { q: 'لو النت قطع؟', a: 'النظام بيحفظ على السيرفر لحظيًا، فمحتاج نت. لو قطع، استنى لحد ما يرجع قبل ما تسجّل حضور أو دفعة.' },
    { q: 'كام مستخدم ينفع؟', a: 'المدير والاستقبال والمدربين، كل واحد بحساب وصلاحيات مختلفة.' },
    { q: 'ينفع أنقل أعضائي الحاليين؟', a: 'أيوه، بننقل قائمة الأعضاء والاشتراكات السارية وقت التركيب.' },
  ];

  steps = [
    { t: 'كلّمنا واتساب', d: 'قولنا عدد الأعضاء والفرع، ونجهّزلك تجربة 14 يوم.' },
    { t: 'بنعمل حساب الجيم', d: 'بنفتح حساب لصاحب الجيم والمستخدمين، وبنظبط البيانات.' },
    { t: 'بننقل أعضاءك', d: 'بنضيف الأعضاء والاشتراكات السارية والمديونيات.' },
    { t: 'تدريب وبداية', d: 'تدريب قصير على الاستقبال والتقارير، وتبدأ تسجّل حضور ودفعات.' },
  ];
}
