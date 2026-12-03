// Add / edit an expense. In a car-rental business an expense can belong to one vehicle (its personal expenses).
import { get, post, put } from '../api.js';
import { esc, openModal, fail, ok, todayEAT } from '../ui.js';
import { busy } from './_kit.js';

export const CATS = ['Rent', 'Salaries', 'Product purchases', 'Equipment purchases', 'Vehicle maintenance', 'Fuel', 'Parking & tolls', 'Car wash & cleaning', 'Insurance & road tax', 'Fines', 'Commissions paid', 'Transport', 'Utilities', 'Marketing', 'Packaging', 'Restocking costs', 'Maintenance', 'Taxes & licences', 'Other'];

export async function expenseForm(ctx, { row = null, vehicleId = null, onDone = () => {} } = {}) {
  const rentals = !!(ctx.biz.modules && ctx.biz.modules.rentals); let vehicles = [];
  if (rentals) { try { vehicles = (await get('/b/rentals/vehicles')).filter(v => !v.archived); } catch (_) { /* no permission to list vehicles */ } }
  const cats = row && !CATS.includes(row.category) ? [row.category, ...CATS] : CATS; const selV = row ? row.vehicle_id : vehicleId;
  const m = openModal({ size: 'modal-sm', title: row ? 'Edit expense' : 'Add expense', body: `<div class="mb-3"><label class="form-label">Category</label><select class="form-select" id="c">${cats.map(c => `<option ${row && row.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
    ${vehicles.length ? `<div class="mb-3"><label class="form-label">Vehicle <span class="muted small">(its personal expense)</span></label><select class="form-select" id="v"><option value="">— General (not for one car) —</option>${vehicles.map(v => `<option value="${v.id}" ${selV == v.id ? 'selected' : ''}>${esc(v.make)} ${esc(v.model)} · ${esc(v.plate)}</option>`).join('')}</select></div>` : ''}
    <div class="mb-3"><label class="form-label">Amount (${esc(ctx.biz.currency)})</label><input type="number" min="0" step="0.01" class="form-control" id="a" value="${row ? row.amount : ''}"></div>
    <div class="mb-3"><label class="form-label">Date</label><input type="date" class="form-control" id="d" value="${row ? String(row.expense_date).slice(0, 10) : todayEAT()}" max="${todayEAT()}"></div>
    <div><label class="form-label">Description</label><input class="form-control" id="n" maxlength="200" value="${esc(row ? row.description || '' : '')}"></div>`, footer: '<button class="btn btn-soft" data-bs-dismiss="modal">Cancel</button><button class="btn btn-fb" id="s">Save</button>' });
  m.el.querySelector('#s').onclick = e => busy(e.currentTarget, 'Saving…', async () => {
    try {
      const v = m.el.querySelector('#v'); const body = { category: m.el.querySelector('#c').value, amount: m.el.querySelector('#a').value, expense_date: m.el.querySelector('#d').value, description: m.el.querySelector('#n').value, vehicle_id: v ? v.value || null : undefined };
      if (row) await put('/b/expenses/' + row.id, body); else await post('/b/expenses', body);
      ok(row ? 'Expense updated' : 'Expense saved'); m.close(); onDone();
    } catch (er) { fail(er); }
  });
  return m;
}
