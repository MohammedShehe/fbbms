// Correct a completed sale (any business): items, quantities, prices, customer, discount, payments, date, notes.
// Same receipt number; stock, totals, profit and the customer's balance are recalculated by the server and every change is audited.
import { get, put } from '../api.js';
import { esc, money, openModal, fail, ok, PAY, debounce, todayEAT } from '../ui.js';
import { busy } from './_kit.js';

const METHODS = Object.keys(PAY);

export async function editSale(ctx, saleId, onDone = () => {}) {
  let s; try { s = await get('/b/sales/' + saleId); } catch (e) { return fail(e); }
  if (!s.editable) return fail(new Error('This sale cannot be edited here (voided, refunded, from a website order, or a rental/service sale).'));
  const lines = s.items.map(i => ({ product_id: i.product_id, name: i.name, qty: i.qty, price: Number(i.unit_price) }));
  const pays = s.payments.filter(p => p.method !== 'credit_note').map(p => ({ method: p.method, amount: Number(p.amount), reference: p.reference || '' }));
  const credit = s.payments.filter(p => p.method === 'credit_note').reduce((t, p) => t + Number(p.amount), 0);
  let payTouched = false, custTouched = false; const discount0 = Number(s.manual_discount || 0);
  const m = openModal({ size: 'modal-lg', title: `Correct sale ${esc(s.receipt_no)}`, body: `<div class="alert-fb mb-3"><i class="bi bi-pencil-square"></i><span>The receipt number stays the same. Stock, totals and profit are recalculated, and this correction is recorded in the audit trail with the reason below.</span></div>
    <div class="tbl-wrap mb-2"><table class="fb-table"><thead><tr><th>Item</th><th style="width:90px">Qty</th><th style="width:130px">Unit price</th><th class="num">Line</th><th></th></tr></thead><tbody id="ln"></tbody></table></div>
    <div class="position-relative mb-3"><input class="form-control" id="ps" placeholder="Add another product (name, SKU or barcode)…" autocomplete="off"><div id="pl" class="list-group position-absolute w-100 shadow" style="z-index:30"></div></div>
    <div class="row g-2 mb-3"><div class="col-md-4"><label class="form-label">Customer name</label><input class="form-control" id="cn" value="${esc(s.customer_name || '')}"></div><div class="col-md-4"><label class="form-label">Phone <span class="muted small">optional</span></label><input class="form-control" id="cp" inputmode="tel" value="${esc(s.customer_phone || '')}"></div><div class="col-md-2"><label class="form-label">Discount</label><input class="form-control" id="dc" type="number" min="0" step="0.01" value="${discount0 || ''}"></div>${ctx.can('sales.backdate') ? `<div class="col-md-2"><label class="form-label">Sale date</label><input class="form-control" id="sd" type="date" max="${todayEAT()}" value="${String(s.sale_date).slice(0, 10)}"></div>` : ''}</div>
    <div class="fb-card py-2 mb-3"><div class="d-flex justify-content-between"><b>Payments</b><span class="small muted" id="pn"></span></div><div id="pr"></div><button class="btn btn-sm btn-soft mt-1" id="pa"><i class="bi bi-plus-lg me-1"></i>Add payment</button><div class="small mt-2" id="ps2"></div></div>
    <div class="row g-2"><div class="col-md-5"><label class="form-label">Notes</label><input class="form-control" id="nt" maxlength="255" value="${esc(s.notes || '')}"></div><div class="col-md-7"><label class="form-label">Reason for the correction *</label><input class="form-control" id="rs" maxlength="255" placeholder="e.g. customer took 5, not 3"></div></div>
    <div class="d-flex justify-content-between fs-5 mt-3"><span>New total</span><b id="tt"></b></div>`, footer: '<button class="btn btn-soft" data-bs-dismiss="modal">Cancel</button><button class="btn btn-fb" id="go">Save correction</button>' });
  const f = x => m.el.querySelector(x);
  const subtotal = () => lines.reduce((t, l) => t + l.qty * l.price, 0);
  const total = () => Math.max(0, subtotal() - (Number(f('#dc').value) || 0));
  const drawPays = () => {
    f('#pr').innerHTML = pays.map((p, i) => `<div class="row g-2 mb-1"><div class="col-5"><select class="form-select form-select-sm" data-pm="${i}">${METHODS.map(k => `<option value="${k}" ${p.method === k ? 'selected' : ''}>${esc(PAY[k][0])}</option>`).join('')}</select></div><div class="col-5"><input class="form-control form-control-sm" type="number" min="0" step="0.01" data-pa="${i}" value="${p.amount}"></div><div class="col-2"><button class="btn btn-sm btn-danger-soft" data-pd="${i}"><i class="bi bi-x"></i></button></div></div>`).join('') || '<div class="small muted">No payment recorded (unpaid / on credit).</div>';
    f('#pr').querySelectorAll('[data-pm]').forEach(x => x.onchange = () => { payTouched = true; pays[x.dataset.pm].method = x.value; recalc(); });
    f('#pr').querySelectorAll('[data-pa]').forEach(x => x.oninput = () => { payTouched = true; pays[x.dataset.pa].amount = Number(x.value) || 0; recalc(); });
    f('#pr').querySelectorAll('[data-pd]').forEach(x => x.onclick = () => { payTouched = true; pays.splice(Number(x.dataset.pd), 1); drawPays(); recalc(); });
  };
  const recalc = () => {
    const t = total(); f('#tt').textContent = money(t);
    const paid = pays.reduce((a, p) => a + p.amount, 0) + credit;
    if (!payTouched && s.paid_status === 'paid') f('#ps2').innerHTML = `<span style="color:var(--success)">Paid in full — it stays paid in full: the difference is added to / taken off the main payment.</span>`;
    else { const bal = t - paid; f('#ps2').innerHTML = bal > 0.009 ? `<span style="color:var(--danger)">Balance on credit: ${money(bal)} (needs a customer name)</span>` : bal < -0.009 ? `<span style="color:var(--danger)">Payments exceed the total by ${money(-bal)}</span>` : '<span style="color:var(--success)">Paid in full</span>'; }
    f('#pn').textContent = credit ? `(+ ${money(credit)} exchange credit)` : '';
  };
  const drawLines = () => {
    f('#ln').innerHTML = lines.map((l, i) => `<tr><td>${esc(l.name)}</td><td><input class="form-control form-control-sm" type="number" min="1" data-q="${i}" value="${l.qty}"></td><td><input class="form-control form-control-sm" type="number" min="0" step="0.01" data-p="${i}" value="${l.price}"></td><td class="num">${money(l.qty * l.price)}</td><td><button class="btn btn-sm btn-danger-soft" data-x="${i}" ${lines.length < 2 ? 'disabled' : ''}><i class="bi bi-x"></i></button></td></tr>`).join('');
    f('#ln').querySelectorAll('[data-q]').forEach(x => x.onchange = () => { lines[x.dataset.q].qty = Math.max(1, parseInt(x.value, 10) || 1); drawLines(); recalc(); });
    f('#ln').querySelectorAll('[data-p]').forEach(x => x.onchange = () => { lines[x.dataset.p].price = Math.max(0, Number(x.value) || 0); drawLines(); recalc(); });
    f('#ln').querySelectorAll('[data-x]').forEach(x => x.onclick = () => { lines.splice(Number(x.dataset.x), 1); drawLines(); recalc(); });
  };
  f('#ps').oninput = debounce(async () => {
    const v = f('#ps').value.trim(); if (v.length < 2) { f('#pl').innerHTML = ''; return; }
    try { const r = await get('/b/products', { q: v, limit: 8 }); const rows = Array.isArray(r) ? r : r.rows || [];
      f('#pl').innerHTML = rows.map(p => `<button type="button" class="list-group-item list-group-item-action" data-a="${p.id}">${esc(p.name)} <small class="muted">${money(p.price)}${p.track_stock ? ' · ' + p.stock_qty + ' in stock' : ''}</small></button>`).join('');
      f('#pl').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const p = rows.find(x => x.id == b.dataset.a); const ex = lines.find(l => l.product_id === p.id); if (ex) ex.qty += 1; else lines.push({ product_id: p.id, name: p.name, qty: 1, price: Number(p.price) }); f('#pl').innerHTML = ''; f('#ps').value = ''; drawLines(); recalc(); });
    } catch (_) { /* ignore */ }
  }, 250);
  ['#cn', '#cp'].forEach(x => f(x).addEventListener('input', () => { custTouched = true; })); f('#dc').oninput = recalc;
  f('#pa').onclick = () => { payTouched = true; pays.push({ method: 'cash', amount: 0, reference: '' }); drawPays(); recalc(); };
  drawLines(); drawPays(); recalc();
  f('#go').onclick = e => busy(e.currentTarget, 'Saving…', async () => {
    try {
      const body = { reason: f('#rs').value, notes: f('#nt').value, items: lines.map(l => ({ product_id: l.product_id, qty: l.qty, unit_price: l.price })), discount: f('#dc').value || 0 };
      if (custTouched) { body.customer_name = f('#cn').value; body.customer_phone = f('#cp').value; }
      if (f('#sd')) body.sale_date = f('#sd').value;
      if (payTouched || s.paid_status !== 'paid') body.payments = pays.filter(p => p.amount > 0).map(p => ({ method: p.method, amount: p.amount, reference: p.reference }));
      await put('/b/sales/' + saleId, body); ok('Sale corrected', s.receipt_no); m.close(); onDone();
    } catch (er) { fail(er); }
  });
  return m;
}
