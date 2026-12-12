import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { Plan } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { Confirm } from '../core/confirm';
import { fmtMoney } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-plans',
  imports: [FormsModule, Icon],
  template: `
    <div class="card">
      <div class="card-head">
        <h3>الباقات والأسعار</h3>
        <div class="spacer"></div>
        @if (auth.isAdmin()) { <button class="btn" (click)="openAdd()"><app-icon name="plus" /> باقة جديدة</button> }
      </div>
      <div class="card-body">
        <div class="grid plan-grid">
          @for (p of db.plans(); track p.id) {
            <div class="plan-card" [class.popular]="p.popular">
              @if (p.popular) { <span class="pop-tag">الأكثر طلبًا</span> }
              <h3>{{ p.name }}</h3>
              <div class="price">{{ fmt(p.price) }} <small>ج.م</small></div>
              <ul>
                <li>{{ p.days }} يوم</li>
                @if (p.sessions) { <li>{{ p.sessions }} حصة مع مدرب</li> } @else { <li>دخول غير محدود</li> }
                <li>{{ countOf(p.id) }} مشترك حالي</li>
              </ul>
              @if (auth.isAdmin()) {
                <div style="display:flex;gap:6px">
                  <button class="btn sm ghost" (click)="openEdit(p)"><app-icon name="edit" /> تعديل</button>
                  <button class="btn sm danger" (click)="remove(p)"><app-icon name="trash" /></button>
                </div>
              }
            </div>
          }
        </div>
      </div>
    </div>

    @if (open()) {
      <div class="overlay" (click)="open.set(false)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>{{ editing() ? 'تعديل باقة' : 'باقة جديدة' }}</h3>
            <button class="icon-btn" (click)="open.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field full">
                <label>اسم الباقة</label>
                <input [(ngModel)]="form.name" placeholder="مثال: ٣ شهور" />
              </div>
              <div class="field">
                <label>المدة (أيام)</label>
                <input type="number" [(ngModel)]="form.days" min="1" />
              </div>
              <div class="field">
                <label>السعر (ج.م)</label>
                <input type="number" [(ngModel)]="form.price" min="0" />
              </div>
              <div class="field">
                <label>عدد الحصص (اختياري)</label>
                <input type="number" [(ngModel)]="form.sessions" min="0" placeholder="اتركها فاضية لدخول غير محدود" />
              </div>
              <div class="field">
                <label>الأكثر طلبًا؟</label>
                <select [(ngModel)]="form.popular">
                  <option [ngValue]="false">لا</option>
                  <option [ngValue]="true">نعم</option>
                </select>
              </div>
            </div>
            @if (err()) { <div class="err-msg" style="margin-top:10px">{{ err() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="save()">{{ editing() ? 'حفظ' : 'إضافة' }}</button>
            <button class="btn ghost" (click)="open.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class PlansPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);
  private confirm = inject(Confirm);
  fmt = fmtMoney;

  open = signal(false);
  editing = signal<Plan | null>(null);
  err = signal('');
  form: { name: string; days: number; price: number; sessions: number | null; popular: boolean } = {
    name: '', days: 30, price: 700, sessions: null, popular: false,
  };

  countOf(planId: string) {
    return [...this.db.currentSubs().values()].filter((s) => s.planId === planId).length;
  }

  openAdd() {
    this.editing.set(null);
    this.form = { name: '', days: 30, price: 700, sessions: null, popular: false };
    this.err.set('');
    this.open.set(true);
  }

  openEdit(p: Plan) {
    this.editing.set(p);
    this.form = { name: p.name, days: p.days, price: p.price, sessions: p.sessions ?? null, popular: !!p.popular };
    this.err.set('');
    this.open.set(true);
  }

  save() {
    if (!this.form.name.trim()) { this.err.set('اكتب اسم الباقة'); return; }
    if (!this.form.days || this.form.days < 1) { this.err.set('المدة لازم تكون يوم على الأقل'); return; }
    const payload = {
      name: this.form.name.trim(),
      days: Number(this.form.days),
      price: Number(this.form.price || 0),
      sessions: this.form.sessions ? Number(this.form.sessions) : undefined,
      popular: this.form.popular,
    };
    const ed = this.editing();
    if (ed) {
      this.db.updatePlan(ed.id, payload);
      this.toast.show('تم تعديل الباقة');
    } else {
      this.db.addPlan(payload);
      this.toast.show('تم إضافة الباقة');
    }
    this.open.set(false);
  }

  async remove(p: Plan) {
    if (this.countOf(p.id) > 0) {
      this.toast.show('مش ممكن تحذف باقة عليها مشتركين حاليين', 'err');
      return;
    }
    if (await this.confirm.ask('حذف باقة ' + p.name + '؟')) {
      this.db.deletePlan(p.id);
      this.toast.show('تم حذف الباقة');
    }
  }
}
