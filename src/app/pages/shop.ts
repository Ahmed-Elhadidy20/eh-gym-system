import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Auth } from '../core/auth';
import { Confirm } from '../core/confirm';
import { Product, ShopSale } from '../core/models';
import { Db } from '../core/store';
import { Toast } from '../core/toast';
import { fmtDate, fmtMoney, todayISO } from '../core/util';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-shop',
  imports: [FormsModule, Icon],
  template: `
    <div class="grid kpis">
      <div class="kpi">
        <div class="kpi-icon tint-green"><app-icon name="cash" /></div>
        <div><div class="label">مبيعات النهاردة</div><div class="value">{{ fmt(todayTotal()) }}</div><div class="hint">ج.م — {{ todaySales().length }} عملية</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-blue"><app-icon name="card" /></div>
        <div><div class="label">المنتجات</div><div class="value">{{ db.products().length }}</div><div class="hint">في المتجر</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-red"><app-icon name="alert" /></div>
        <div><div class="label">مخزون قرب يخلص</div><div class="value">{{ lowStock().length }}</div><div class="hint">٥ قطع أو أقل</div></div>
      </div>
      <div class="kpi">
        <div class="kpi-icon tint-slate"><app-icon name="chart" /></div>
        <div><div class="label">قيمة المخزون</div><div class="value">{{ fmt(stockValue()) }}</div><div class="hint">ج.م بسعر البيع</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3>المتجر</h3>
        <div class="spacer"></div>
        @if (auth.isAdmin()) { <button class="btn" (click)="openProduct()"><app-icon name="plus" /> منتج جديد</button> }
      </div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:14px">
        <div class="search">
          <app-icon name="search" />
          <input placeholder="ابحث باسم المنتج" [ngModel]="search()" (ngModelChange)="search.set($event)" />
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>المنتج</th><th>السعر</th><th>المخزون</th><th>بيع سريع</th><th></th></tr></thead>
            <tbody>
              @for (p of rows(); track p.id) {
                <tr>
                  <td><div class="cell-main">{{ p.name }}</div><div class="cell-sub">{{ p.category || '—' }}</div></td>
                  <td><b>{{ fmt(p.price) }} ج.م</b></td>
                  <td>
                    <span [class]="'badge ' + (p.stock <= 0 ? 'red' : p.stock <= 5 ? 'amber' : 'green')">{{ p.stock }}</span>
                  </td>
                  <td>
                    @if (auth.canWrite()) {
                      <div style="display:flex;gap:6px;align-items:center">
                        <input type="number" style="width:70px" [ngModel]="qty()[p.id] ?? 1" (ngModelChange)="setQty(p.id, $event)" min="1" />
                        <button class="btn sm green" [disabled]="p.stock <= 0" (click)="sell(p)">بيع</button>
                      </div>
                    }
                  </td>
                  <td>
                    @if (auth.isAdmin()) {
                      <div class="row-actions">
                        <button class="btn sm ghost" (click)="openProduct(p)"><app-icon name="edit" /></button>
                        <button class="btn sm danger" (click)="remove(p)"><app-icon name="trash" /></button>
                      </div>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5"><div class="empty"><b>مفيش منتجات</b>ضيف مكملات أو مشروبات أو مناشف</div></td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h3>مبيعات النهاردة</h3><div class="spacer"></div><b>{{ fmt(todayTotal()) }} ج.م</b></div>
      <div class="card-body list">
        @for (s of todaySales(); track s.id) {
          <div class="list-row">
            <div class="grow"><b>{{ s.qty }} × {{ s.name }}</b><small>{{ methodLabel(s.method) }} — {{ s.memberId ? db.memberName(s.memberId) : 'بدون عضو' }}</small></div>
            <b>{{ fmt(s.total) }} ج.م</b>
            @if (auth.canWrite()) { <button class="btn sm ghost" (click)="undo(s)">تراجع</button> }
          </div>
        } @empty { <div class="empty">مفيش مبيعات النهاردة</div> }
      </div>
    </div>

    @if (open()) {
      <div class="overlay" (click)="open.set(false)">
        <div class="modal" style="max-width:480px" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <h3>{{ editing() ? 'تعديل منتج' : 'منتج جديد' }}</h3>
            <button class="icon-btn" (click)="open.set(false)"><app-icon name="close" /></button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <div class="field full"><label>اسم المنتج</label><input [(ngModel)]="form.name" placeholder="مثال: واي بروتين ٢ كيلو" /></div>
              <div class="field"><label>السعر (ج.م)</label><input type="number" [(ngModel)]="form.price" min="0" /></div>
              <div class="field"><label>المخزون</label><input type="number" [(ngModel)]="form.stock" min="0" /></div>
              <div class="field full"><label>التصنيف</label><input [(ngModel)]="form.category" placeholder="مكملات / مشروبات / مناشف" /></div>
            </div>
            @if (err()) { <div class="err-msg" style="margin-top:10px">{{ err() }}</div> }
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="saveProduct()">{{ editing() ? 'حفظ' : 'إضافة' }}</button>
            <button class="btn ghost" (click)="open.set(false)">إلغاء</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ShopPage {
  db = inject(Db);
  auth = inject(Auth);
  private toast = inject(Toast);
  private confirm = inject(Confirm);

  fmt = fmtMoney;
  search = signal('');
  qty = signal<Record<string, number>>({});
  open = signal(false);
  editing = signal<Product | null>(null);
  err = signal('');
  form: { name: string; price: number; stock: number; category: string } = { name: '', price: 0, stock: 0, category: '' };

  rows = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.db.products().filter((p) => !q || p.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  });

  todaySales = computed(() => this.db.sales().filter((s) => s.date === todayISO()).sort((a, b) => b.id.localeCompare(a.id)));
  todayTotal = computed(() => this.todaySales().reduce((a, s) => a + s.total, 0));
  lowStock = computed(() => this.db.products().filter((p) => p.stock <= 5));
  stockValue = computed(() => this.db.products().reduce((a, p) => a + p.price * p.stock, 0));

  methodLabel(m: string) { return m === 'card' ? 'بطاقة' : m === 'wallet' ? 'محفظة' : 'نقدي'; }

  setQty(id: string, v: number) {
    this.qty.set({ ...this.qty(), [id]: Math.max(1, Number(v) || 1) });
  }

  async sell(p: Product) {
    const n = Math.max(1, Number(this.qty()[p.id] ?? 1));
    const ok = await this.confirm.ask(
      'بيع ' + n + ' × ' + p.name + ' بمبلغ ' + this.fmt(n * p.price) + ' ج.م؟\nهينقص من المخزون (' + p.stock + ' → ' + (p.stock - n) + ').',
      { title: 'تأكيد البيع', okLabel: 'نعم، بِع', danger: false },
    );
    if (!ok) return;
    const r = this.db.sell(p.id, n, { method: 'cash' });
    if (!r.ok) { this.toast.show(r.message, 'err'); return; }
    this.toast.undo(r.message, () => { if (r.saleId) this.db.undoSale(r.saleId); });
  }

  async undo(s: ShopSale) {
    const ok = await this.confirm.ask('إلغاء بيع ' + s.qty + ' × ' + s.name + '؟\nالمخزون هيرجع زي ما كان.', { title: 'تراجع عن بيع', okLabel: 'نعم، الغِ' });
    if (!ok) return;
    this.db.undoSale(s.id);
    this.toast.show('اتلغى البيع ورجع المخزون');
  }

  openProduct(p: Product | null = null) {
    this.editing.set(p);
    this.form = p ? { name: p.name, price: p.price, stock: p.stock, category: p.category ?? '' } : { name: '', price: 0, stock: 0, category: '' };
    this.err.set('');
    this.open.set(true);
  }

  async saveProduct() {
    if (!this.form.name.trim()) { this.err.set('اكتب اسم المنتج'); return; }
    if (Number(this.form.price) < 0) { this.err.set('السعر مش ممكن يكون سالب'); return; }
    const ed = this.editing();
    const payload = {
      name: this.form.name.trim(), price: Number(this.form.price || 0),
      stock: Number(this.form.stock || 0), category: this.form.category.trim(),
    };
    if (ed) {
      const prev = { ...ed };
      this.db.updateProduct(ed.id, payload);
      this.toast.undo('تم تعديل المنتج', () => this.db.restoreProduct(prev));
    } else {
      const created = this.db.addProduct(payload);
      this.toast.undo('تم إضافة ' + created.name, () => this.db.deleteProduct(created.id));
    }
    this.open.set(false);
  }

  async remove(p: Product) {
    const ok = await this.confirm.ask('حذف ' + p.name + ' من المتجر؟', { title: 'حذف منتج', okLabel: 'نعم، احذف' });
    if (!ok) return;
    this.db.deleteProduct(p.id);
    this.toast.undo('تم حذف ' + p.name, () => this.db.restoreProduct(p));
  }
}
