// Per-vehicle accounts: what the car earned, its own expenses, the leasing fee and the profit, cycle by cycle.
import { get } from '../api.js';
import { esc, money, num, fmtDate, openModal, fail, pill, skeleton, empty } from '../ui.js';
import { bar } from './_kit.js';
import { bookingDetail, vehName } from './_rental.js';
import { expenseForm } from './_expense.js';

export const cycleLabel = c => `${fmtDate(c.start)} → ${fmtDate(c.end)}`;
const col = v => (v < 0 ? 'var(--danger)' : 'var(--success)');

/** Small summary block used on cards: income / expenses / lease / profit with a lease progress bar. */
export function cycleSummary(c, { daysToClose = null } = {}) {
  if (!c) return '';
  const lease = Number(c.lease_fee) > 0;
  return `<div class="mt-2 p-2 rounded" style="border:1px solid var(--border)"><div class="d-flex justify-content-between small muted"><span>This cycle · ${cycleLabel(c)}</span>${daysToClose !== null ? `<span>closes in ${daysToClose} d</span>` : ''}</div>
    <div class="row g-1 text-center mt-1"><div class="col-3"><div class="small muted">Income</div><b class="small">${money(c.revenue)}</b></div><div class="col-3"><div class="small muted">Expenses</div><b class="small">${money(c.expenses)}</b></div><div class="col-3"><div class="small muted">Lease</div><b class="small">${lease ? money(c.lease_fee) : '—'}</b></div><div class="col-3"><div class="small muted">${c.profit < 0 && lease ? 'Short' : 'Profit'}</div><b class="small" style="color:${lease && !c.lease_covered ? 'var(--warning)' : col(c.profit)}">${lease && !c.lease_covered ? money(c.lease_remaining) : money(c.profit)}</b></div></div>
    ${lease ? `<div class="mt-1">${bar(c.lease_progress_pct, c.lease_covered ? 'var(--success)' : 'var(--warning)')}<div class="small muted mt-1">${c.lease_covered ? 'Lease covered — profit is being counted' : `${money(c.lease_remaining)} more needed to cover the lease before profit starts`}</div></div>` : ''}</div>`;
}

export async function openVehicleAccounts(ctx, vehicleId, onChange = () => {}) {
  const m = openModal({ size: 'modal-xl', title: 'Vehicle accounts', body: skeleton(5, 40) });
  let at = null;
  const draw = async () => {
    let d; try { d = await get(`/b/rentals/vehicles/${vehicleId}/accounts`, { cycles: 24, at: at || undefined }); } catch (e) { m.close(); return fail(e); }
    const v = d.vehicle, c = d.current, s = d.selected, st = s.statement; const sel = st.start === c.start;
    m.el.querySelector('.modal-title').innerHTML = `${esc(vehName(v))} <small class="muted">${esc(v.plate)}</small>`;
    const lease = d.lease.configured;
    m.el.querySelector('.modal-body').innerHTML = `
      <div class="d-flex flex-wrap justify-content-between gap-2 mb-3"><div class="small muted">${lease ? `Leasing: <b>${money(d.lease.fee)}</b> per month${d.lease.day ? `, paid on day <b>${d.lease.day}</b> of each month` : ''}. The cycle closes and a new one starts on the lease date.` : 'No leasing set for this vehicle (calendar-month accounts). Set it under Vehicles → Edit → Leasing.'}</div>${ctx.can('expenses.manage') ? '<button class="btn btn-sm btn-fb" id="ax"><i class="bi bi-plus-lg me-1"></i>Add expense for this car</button>' : ''}</div>
      <div class="row g-2 mb-3">${[['Income (rentals)', money(st.revenue), 'var(--success)'], ['Own expenses', money(st.expenses), 'var(--danger)'], ['Net before lease', money(st.net_before_lease), 'var(--primary)'], ['Lease fee', lease ? money(st.lease_fee) : '—', 'var(--info)'], [st.closed ? (st.profit < 0 ? 'Result (shortfall)' : 'Profit') : (st.lease_covered ? 'Profit so far' : 'Profit so far'), st.closed || st.lease_covered || !lease ? money(st.profit) : money(0), col(st.profit)]].map(([l, v2, cc]) => `<div class="col-6 col-md"><div class="kpi" style="--c:${cc}"><div class="lbl">${l}</div><div class="val" style="font-size:1.25rem">${v2}</div></div></div>`).join('')}</div>
      <div class="mb-3"><div class="d-flex justify-content-between small"><b>${sel ? 'Current cycle' : 'Closed cycle'} · ${cycleLabel(st)}</b><span class="muted">${sel ? `closes in ${d.days_to_close} day(s) (${fmtDate(c.next_lease_date)})` : `${pill('Closed', 'info')}`}</span></div>${lease ? `<div class="mt-1">${bar(st.lease_progress_pct, st.lease_covered ? 'var(--success)' : 'var(--warning)')}</div><div class="small muted mt-1">${st.lease_covered ? `Lease covered. ${st.closed ? 'Profit' : 'Profit so far'}: <b style="color:${col(st.profit)}">${money(st.profit)}</b>` : `Lease not fully covered: ${money(st.lease_remaining)} short${st.closed ? ' when the cycle closed' : ' so far — no profit is counted until the lease is covered'}.`}</div>` : ''}</div>
      ${sel ? '' : '<div class="mb-2"><button class="btn btn-sm btn-soft" id="cur"><i class="bi bi-arrow-return-left me-1"></i>Back to current cycle</button></div>'}
      <div class="row g-3"><div class="col-lg-6"><h6>Rentals in this cycle (${s.bookings.length})</h6><div class="tbl-wrap"><table class="fb-table"><thead><tr><th>Booking</th><th>Customer</th><th>Dates</th><th class="num">Total</th></tr></thead><tbody>${s.bookings.map(b => `<tr data-b="${b.id}" style="cursor:pointer"><td>${esc(b.booking_no)}</td><td>${esc(b.customer_name)}</td><td>${fmtDate(b.pickup_date)} → ${fmtDate(b.return_date)}</td><td class="num">${money(b.total)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted text-center">No rentals in this cycle</td></tr>'}</tbody></table></div></div>
      <div class="col-lg-6"><h6>Expenses of this car (${s.expenses.length})</h6><div class="tbl-wrap"><table class="fb-table"><thead><tr><th>Date</th><th>Category</th><th>Details</th><th class="num">Amount</th></tr></thead><tbody>${s.expenses.map(e => `<tr><td>${fmtDate(e.expense_date)}</td><td>${esc(e.category)}</td><td>${esc(e.description || '')}</td><td class="num">${money(e.amount)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted text-center">No expenses recorded for this car in this cycle</td></tr>'}</tbody></table></div></div></div>
      <h6 class="mt-3">Past cycles <small class="muted">(kept permanently — tap one to see its details)</small></h6>
      <div class="tbl-wrap"><table class="fb-table"><thead><tr><th>Cycle</th><th class="num">Rentals</th><th class="num">Days</th><th class="num">Income</th><th class="num">Expenses</th><th class="num">Lease</th><th class="num">Profit</th></tr></thead><tbody>${d.closed.filter(x => x.revenue || x.expenses || x.lease_fee).map(x => `<tr data-c="${x.start}" style="cursor:pointer"><td>${cycleLabel(x)}</td><td class="num">${num(x.bookings)}</td><td class="num">${num(x.days_rented)}</td><td class="num">${money(x.revenue)}</td><td class="num">${money(x.expenses)}</td><td class="num">${money(x.lease_fee)}</td><td class="num" style="color:${col(x.profit)}"><b>${money(x.profit)}</b></td></tr>`).join('') || '<tr><td colspan="7" class="muted text-center">No closed cycles yet</td></tr>'}</tbody></table></div>`;
    const q = x => m.el.querySelector(x);
    m.el.querySelectorAll('[data-c]').forEach(r => r.onclick = () => { at = r.dataset.c; draw(); });
    m.el.querySelectorAll('[data-b]').forEach(r => r.onclick = () => bookingDetail(ctx, Number(r.dataset.b), () => { onChange(); draw(); }));
    if (q('#cur')) q('#cur').onclick = () => { at = null; draw(); };
    if (q('#ax')) q('#ax').onclick = () => expenseForm(ctx, { vehicleId, onDone: () => { onChange(); draw(); } });
  };
  await draw(); return m;
}
