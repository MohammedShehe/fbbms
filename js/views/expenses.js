import { get, post } from '../api.js';
import { esc, money, fmtDate, openModal, fail, ok, empty, skeleton, confirmBox, todayEAT, addDays, debounce, downloadCSV, pill } from '../ui.js';
import { expenseForm } from './_expense.js';

export async function render(el, ctx) {
  const st = { from: todayEAT().slice(0, 8) + '01', to: todayEAT(), q: '' };
  el.innerHTML = `<div class="page-head"><div><h1>Expenses</h1><p>Record what the business spends so net profit is accurate.</p></div><div class="d-flex gap-2"><button class="btn btn-soft" id="csv"><i class="bi bi-download me-1"></i>CSV</button><button class="btn btn-fb" id="add"><i class="bi bi-plus-lg me-1"></i>Add expense</button></div></div>
  <div class="filters"><div class="search"><i class="bi bi-search"></i><input id="q" class="form-control" placeholder="Search description or category…"></div><input type="date" id="from" class="form-control" value="${st.from}"><input type="date" id="to" class="form-control" value="${st.to}"></div>
  <div class="kpi mb-3" style="--c:var(--danger)"><div class="lbl">Total spent in range</div><div class="val" id="tot">—</div></div>
  <div class="tbl-wrap"><table class="fb-table stack"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Vehicle</th><th>By</th><th class="num">Amount</th><th></th></tr></thead><tbody id="rows"></tbody></table></div>`;
  const $ = s => el.querySelector(s); let data = null;
  const load = async () => { $('#rows').innerHTML = `<tr><td colspan="7">${skeleton(4, 22)}</td></tr>`; try { data = await get('/b/expenses', st); $('#tot').textContent = money(data.total);
    $('#rows').innerHTML = data.rows.length ? data.rows.map(r => `<tr class="${r.voided ? 'voided' : ''}"><td data-label="Date">${fmtDate(r.expense_date)}</td><td data-label="Category">${pill(r.category, 'gold')}</td><td data-label="Note">${esc(r.description || '—')}</td><td data-label="Vehicle">${r.v_plate ? esc(`${r.v_make} ${r.v_model} · ${r.v_plate}`) : '—'}</td><td data-label="By">${esc(r.user_name)}</td><td class="num" data-label="Amount"><b>${money(r.amount)}</b></td><td class="nolabel keep">${r.voided ? pill('Voided', 'danger') : `<div class="d-flex gap-1 justify-content-end"><button class="btn btn-sm btn-soft" data-e="${r.id}" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn btn-sm btn-danger-soft" data-v="${r.id}" title="Void"><i class="bi bi-x-lg"></i></button></div>`}</td></tr>`).join('') : `<tr><td colspan="7">${empty('bi-wallet2', 'No expenses in this range')}</td></tr>`;
    $('#rows').querySelectorAll('[data-e]').forEach(b => b.onclick = () => expenseForm(ctx, { row: data.rows.find(x => x.id == b.dataset.e), onDone: load }));
    $('#rows').querySelectorAll('[data-v]').forEach(b => b.onclick = async () => { if (!(await confirmBox({ title: 'Void this expense?', message: 'It will stop counting in profit. A record stays in the audit trail.', confirmText: 'Void', danger: true }))) return; try { await post(`/b/expenses/${b.dataset.v}/void`); ok('Expense voided'); load(); } catch (e) { fail(e); } }); } catch (e) { $('#rows').innerHTML = `<tr><td colspan="7">${empty('bi-exclamation-triangle', 'Error', e.message)}</td></tr>`; } };
  ['from', 'to'].forEach(k => $('#' + k).onchange = e => { st[k] = e.target.value; load(); }); $('#q').oninput = debounce(e => { st.q = e.target.value; load(); }, 300);
  $('#csv').onclick = () => data && downloadCSV('expenses.csv', [['Date', 'Category', 'Description', 'Vehicle', 'By', 'Amount', 'Voided'], ...data.rows.map(r => [r.expense_date, r.category, r.description, r.v_plate || '', r.user_name, r.amount, r.voided ? 'yes' : ''])]);
  $('#add').onclick = () => expenseForm(ctx, { onDone: load });
  load();
}
