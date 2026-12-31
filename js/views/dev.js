// Developer console: manages the whole platform (businesses, super admins, theme, global audit)
import { get, post, put, del, session, api, downloadBlob } from '../api.js';
import { bizLogo, esc, money, num, compact, shortDay, openModal, fail, ok, pill, initials, ago, fmtDateTime, empty, skeleton, confirmBox, applyTheme, chartTheme, PALETTE, pager, debounce, greeting } from '../ui.js';
import { API_BASE } from '../config.js';
import { mountLogoManager } from '../logo-manager.js';
import { prepareLogo } from '../ui.js';
import { detailText } from './audit.js';
import { billChip, billingModal, devBilling } from './dev-billing.js';

const showPw = (name, email, pw) => openModal({ title: '🔑 Temporary password', size: 'modal-sm', body: `<p>For <b>${esc(name)}</b> (${esc(email)}). Shown <b>only once</b>; they must change it at first sign-in.</p><div class="pw-box">${esc(pw)}</div><button class="btn btn-soft w-100 mt-3" onclick="navigator.clipboard.writeText('${esc(pw)}');this.textContent='Copied ✓'">Copy</button>` });
const openBiz = id => { session.biz = id; location.hash = '#/dashboard'; location.reload(); };
let charts = [];

export const views = {
  season: async (el, ctx) => (await import('./dev-season.js')).render(el, ctx),
  async overview(el, ctx) {
    const g = greeting(ctx.profile.name);
    el.innerHTML = `<div class="hero"><h1>${esc(g.title)}</h1><p>Developer console — every business on FBBMS at a glance.</p></div><div id="o">${skeleton(5, 70)}</div>`;
    const load = async () => {
      const d = await get('/developer/overview'); const T = d.totals;
      const currencyRows = d.revenue_by_currency || [];
      const fmtCurrency = (value, currency) => `${esc(currency || '—')} ${num(value)}`;
      const revenueCards = currencyRows.length ? currencyRows.map(r => `<div class="col-6 col-xl-3"><div class="kpi" style="--c:var(--success)"><div class="ico"><i class="bi bi-cash-stack"></i></div><div class="lbl">Revenue today · ${esc(r.currency)}</div><div class="val">${fmtCurrency(r.revenue_today, r.currency)}</div><div class="sub">Month: ${fmtCurrency(r.revenue_month, r.currency)}</div></div></div>`).join('') : `<div class="col-12"><div class="fb-card muted">No revenue data yet.</div></div>`;
      const businessRows = d.per_business.map(b => `<div class="feed-item"><img src="${esc(bizLogo({ slug: b.slug, theme: { logo_url: b.logo_url } }))}" width="36" height="36" style="object-fit:contain"><div class="flex-grow-1"><div class="fw-semibold">${esc(b.name)} ${b.status === 'suspended' ? pill('Suspended', 'danger') : ''}</div><div class="small muted">Today ${fmtCurrency(b.revenue_today, b.currency)} · Month ${fmtCurrency(b.revenue_month, b.currency)}</div></div><button class="btn btn-sm btn-soft" data-open="${b.id}">Open</button></div>`).join('');
      const currencyGroups = [...new Set((d.series || []).map(s => s.currency || '—'))];
      const chartPanels = currencyGroups.length ? currencyGroups.map((currency, i) => `<div class="fb-card mb-3"><h3>Revenue trend · ${esc(currency)}</h3><div class="card-sub">Last 14 days · values are only compared within this currency</div><div class="chart-box"><canvas id="revenue-currency-${i}"></canvas></div></div>`).join('') : `<div class="fb-card muted">No completed sales in the last 14 days.</div>`;
      el.querySelector('#o').innerHTML = `<div class="row g-3 mb-3"><div class="col-6 col-xl-3"><div class="kpi" style="--c:var(--primary)"><div class="ico"><i class="bi bi-shop-window"></i></div><div class="lbl">Businesses</div><div class="val">${num(T.active_businesses)}/${num(T.businesses)}</div><div class="sub">active / total</div></div></div>${revenueCards}<div class="col-6 col-xl-3"><div class="kpi" style="--c:#b07cff"><div class="ico"><i class="bi bi-people"></i></div><div class="lbl">People</div><div class="val">${num(T.super_admins + T.sub_admins)}</div><div class="sub">${num(T.super_admins)} super admins · ${num(T.sub_admins)} shopkeepers</div></div></div></div>
      <div class="row g-3 mb-3"><div class="col-lg-8"><h3 class="mb-2">Revenue by currency</h3>${chartPanels}</div>
      <div class="col-lg-4"><div class="fb-card h-100"><h3>Businesses</h3><div class="card-sub">Today & this month · each business currency</div>${businessRows || empty('bi-shop', 'No businesses yet')}</div></div></div>
      <div class="fb-card"><h3>Recent platform activity</h3><div class="card-sub">Latest actions across all businesses</div>${d.recent.map(a => `<div class="feed-item"><div class="avatar"><i class="bi bi-activity"></i></div><div class="flex-grow-1"><div class="fw-semibold small">${esc(a.action)} <span class="muted">· ${esc(a.business || 'platform')}</span></div><div class="small muted text-truncate" style="max-width:600px">${esc(a.user_name || 'system')} · ${esc(detailText(a.details))}</div></div><div class="small muted">${ago(a.created_at)}</div></div>`).join('')}</div>`;
      el.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openBiz(Number(b.dataset.open)));
      charts.forEach(c => c.destroy()); charts = [];
      const t = chartTheme(); Chart.defaults.color = t.text;
      currencyGroups.forEach((currency, i) => {
        const series = d.series.filter(s => (s.currency || '—') === currency);
        const names = [...new Set(series.map(s => s.name))];
        const canvas = el.querySelector(`#revenue-currency-${i}`); if (!canvas) return;
        charts.push(new Chart(canvas, { type: 'line', data: { labels: d.days.map(shortDay), datasets: (names.length ? names : ['No sales']).map((n, j) => ({ label: n, data: d.days.map(day => { const r = series.find(s => s.d === day && s.name === n); return r ? Number(r.revenue) : 0; }), borderColor: PALETTE[j % PALETTE.length], backgroundColor: PALETTE[j % PALETTE.length] + '22', fill: true, tension: .38, pointRadius: 0, borderWidth: 2.5 })) }, options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { labels: { usePointStyle: true } }, tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmtCurrency(c.raw, currency)}` } } }, scales: { x: { grid: { display: false } }, y: { grid: { color: t.grid }, beginAtZero: true, ticks: { callback: v => `${currency} ${compact(v)}` } } } } }));
      });
    };
    await load(); ctx.cleanup = () => { charts.forEach(c => c.destroy()); charts = []; }; ['sale.new', 'order.new'].forEach(e => ctx.on(e, debounce(load, 800)));
  },

  async businesses(el, ctx) {
    el.innerHTML = `<div class="page-head"><div><h1>Businesses</h1><p>Register shops, manage their Super Admins and control access.</p></div><button class="btn btn-fb" id="new"><i class="bi bi-plus-lg me-1"></i>Register business</button></div><div class="row g-3" id="l">${skeleton(3, 150)}</div>`;
    let list = [], tpls = [], curs = [];
    const load = async () => { [list, tpls, curs] = await Promise.all([get('/developer/businesses'), tpls.length ? tpls : get('/developer/templates'), curs.length ? curs : get('/developer/currencies')]); draw(); };
    const curSelect = (id, val) => `<select class="form-select" id="${id}">${curs.map(c => `<option value="${esc(c.code)}" ${c.code === val ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}${val && !curs.some(c => c.code === val) ? `<option value="${esc(val)}" selected>${esc(val)} (current)</option>` : ''}</select>`;
    const draw = () => {
      el.querySelector('#l').innerHTML = list.map(b => `<div class="col-md-6 col-xl-4"><div class="fb-card h-100 ${b.status === 'suspended' ? 'opacity-75' : ''}"><div class="d-flex gap-3 align-items-center mb-3"><img src="${esc(bizLogo(b))}" width="54" height="54" style="object-fit:contain"><div class="flex-grow-1"><div class="fw-bold fs-6">${esc(b.name)}</div><div class="small muted">${esc(b.tagline || '')}</div></div>${b.status === 'active' ? pill('Active', 'success') : pill('Suspended', 'danger')}</div>
        <div class="row text-center g-2 mb-3"><div class="col-4"><div class="fw-bold">${b.super_admins}</div><div class="small muted">Super admins</div></div><div class="col-4"><div class="fw-bold">${b.sub_admins}</div><div class="small muted">Shopkeepers</div></div><div class="col-4"><div class="fw-bold">${b.products}</div><div class="small muted">Products</div></div></div>
        <div class="small muted mb-3">${pill(b.template, 'gold')} ${billChip(b.billing)} code <b>${esc(b.code)}</b> · ${esc(b.settings.website || 'no website')} · ${num(b.sales_count)} sales</div><div class="d-flex flex-wrap gap-2"><button class="btn btn-sm btn-fb" data-o="${b.id}">Open</button><button class="btn btn-sm btn-soft" data-bl="${b.id}"><i class="bi bi-cash-coin me-1"></i>Billing</button><button class="btn btn-sm btn-soft" data-a="${b.id}"><i class="bi bi-person-gear me-1"></i>Admins</button><button class="btn btn-sm btn-soft" data-e="${b.id}"><i class="bi bi-pencil me-1"></i>Edit</button></div></div></div>`).join('') || empty('bi-shop', 'No businesses yet');
      el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => openBiz(Number(b.dataset.o)));
      el.querySelectorAll('[data-bl]').forEach(b => b.onclick = () => billingModal(list.find(x => x.id == b.dataset.bl), load));
      el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(list.find(x => x.id == b.dataset.e)));
      el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => admins(list.find(x => x.id == b.dataset.a)));
    };
    function create() {
      let tk = tpls[0].key;
      const m = openModal({ size: 'modal-lg', title: 'Register a new business', body: `<div class="mb-3"><label class="form-label">Choose a template</label><div class="row g-2" id="tp">${tpls.map(t => `<div class="col-md-4"><div class="fb-card tpl" data-k="${t.key}" style="cursor:pointer;padding:14px"><div class="fw-bold">${esc(t.label)}</div><div class="small muted">${esc(t.description)}</div><div class="small mt-2" style="color:${t.theme.primary}">● ${t.categories.length} starter categor${t.categories.length === 1 ? 'y' : 'ies'} · ${esc(t.currency)}${t.starter_services ? ` · ${t.starter_services} services` : ''}</div></div></div>`).join('')}</div></div>
        <div class="row g-3"><div class="col-md-8"><label class="form-label">Business name *</label><input class="form-control" id="n" placeholder="e.g. Four Brothers Pharmacy"></div><div class="col-md-4"><label class="form-label">Short name</label><input class="form-control" id="sn"></div><div class="col-md-4"><label class="form-label">Code (receipts) *</label><input class="form-control" id="cd" maxlength="6" placeholder="FP"></div><div class="col-md-4"><label class="form-label">Web slug</label><input class="form-control" id="sl" placeholder="auto"></div><div class="col-md-4"><label class="form-label">Currency *</label>${curSelect('cu', tpls[0].currency || 'TZS')}</div><div class="col-12"><label class="form-label">Tagline</label><input class="form-control" id="tg"></div><div class="col-md-6"><label class="form-label">Phone</label><input class="form-control" id="ph"></div><div class="col-md-6"><label class="form-label">Public website (optional)</label><input class="form-control" id="web" placeholder="example.online"></div>
        <div class="col-12"><label class="form-label">Logo (optional)</label><input type="file" class="form-control" id="lgf" accept="image/png,image/jpeg,image/webp"><div class="small muted">PNG with a transparent background looks best. You can change it later.</div></div>
        <div class="col-12 form-check form-switch ms-2"><input class="form-check-input" type="checkbox" id="hasweb"><label class="form-check-label">This business has a public website with online ordering</label></div></div>`, footer: '<button class="btn btn-soft" data-bs-dismiss="modal">Cancel</button><button class="btn btn-fb" id="go">Create business</button>' });
      const mark = () => m.el.querySelectorAll('.tpl').forEach(c => { c.style.borderColor = c.dataset.k === tk ? 'var(--primary)' : ''; }); mark();
      m.el.querySelectorAll('.tpl').forEach(c => c.onclick = () => { tk = c.dataset.k; mark(); m.el.querySelector('#hasweb').checked = tk === 'scents'; const tp = tpls.find(x => x.key === tk); if (tp && tp.currency) m.el.querySelector('#cu').value = tp.currency; }); m.el.querySelector('#hasweb').checked = tk === 'scents';
      m.el.querySelector('#go').onclick = async () => { const v = id => m.el.querySelector('#' + id).value; const lf = m.el.querySelector('#lgf').files[0]; let lg = null; try { if (lf) lg = await prepareLogo(lf); } catch (e) { return fail(e); } const go = m.el.querySelector('#go'); go.disabled = true; go.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Creating…'; try { const made = await post('/developer/businesses', { name: v('n'), short_name: v('sn'), code: v('cd'), slug: v('sl'), currency: v('cu'), tagline: v('tg'), template: tk, settings: { phone: v('ph'), website: v('web'), has_website: m.el.querySelector('#hasweb').checked, website_enabled: m.el.querySelector('#hasweb').checked } }); if (lg) { try { await post(`/developer/businesses/${made.id}/logo`, { data: lg.data }); } catch (e) { fail(e); } } ok('Business created', 'Now add its Super Admin.'); m.close(); load(); } catch (e) { go.disabled = false; go.textContent = 'Create business'; fail(e); } };
    }
    function edit(b) {
      const m = openModal({ title: `Edit · ${esc(b.name)}`, body: `<div class="row g-3"><div class="col-md-8"><label class="form-label">Name</label><input class="form-control" id="n" value="${esc(b.name)}"></div><div class="col-md-4"><label class="form-label">Short name</label><input class="form-control" id="sn" value="${esc(b.short_name)}"></div><div class="col-12"><label class="form-label">Tagline</label><input class="form-control" id="tg" value="${esc(b.tagline || '')}"></div><div class="col-md-6"><label class="form-label">Web slug (used by the public site API)</label><input class="form-control" id="sl" value="${esc(b.slug)}"></div><div class="col-md-6"><label class="form-label">Status</label><select class="form-select" id="st"><option value="active" ${b.status === 'active' ? 'selected' : ''}>Active</option><option value="suspended" ${b.status === 'suspended' ? 'selected' : ''}>Suspended (nobody can sign in)</option></select></div><div class="col-md-6"><label class="form-label">Business type</label><select class="form-select" id="ty">${tpls.map(t => `<option value="${t.key}" ${t.key === b.template ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}${tpls.some(t => t.key === b.template) ? '' : `<option value="${esc(b.template)}" selected>${esc(b.template)}</option>`}</select></div><div class="col-md-6"><label class="form-label">Currency</label>${curSelect('cur', b.currency)}</div><div class="col-12" id="tyBox" style="display:none"></div><div class="col-md-6"><label class="form-label">Primary colour</label><input type="color" class="form-control form-control-color w-100" id="c1" value="${esc(b.theme.primary || '#d4af55')}"></div><div class="col-md-6"><label class="form-label">Accent colour</label><input type="color" class="form-control form-control-color w-100" id="c2" value="${esc(b.theme.accent || '#f1d98a')}"></div><div class="col-12 form-check form-switch ms-2"><input class="form-check-input" type="checkbox" id="hw" ${b.settings.has_website ? 'checked' : ''}><label class="form-check-label">Has public website</label></div></div>`, footer: '<button class="btn btn-danger-soft me-auto" id="del"><i class="bi bi-trash me-1"></i>Delete business…</button><button class="btn btn-soft" data-bs-dismiss="modal">Cancel</button><button class="btn btn-fb" id="go">Save</button>' });
      m.el.querySelector('.modal-body').insertAdjacentHTML('afterbegin', '<div class="mb-3 pb-3 border-bottom"><label class="form-label">Business logo</label><div id="lgHost"></div></div>');
      mountLogoManager(m.el.querySelector('#lgHost'), { biz: b, base: `/developer/businesses/${b.id}/logo`, onChange: nb => { b.theme = nb.theme; load(); } });
      const f = id => m.el.querySelector('#' + id);
      // Switching the business type: show exactly what will be added, and that existing data stays.
      f('ty').onchange = async () => {
        const box = f('tyBox'); if (f('ty').value === b.template) { box.style.display = 'none'; box.innerHTML = ''; return; }
        box.style.display = ''; box.innerHTML = '<div class="small muted"><span class="spinner-border spinner-border-sm me-1"></span>Checking what would change…</div>';
        try {
          const p = await get(`/developer/businesses/${b.id}/type-preview`, { template: f('ty').value }); const t = tpls.find(x => x.key === f('ty').value);
          box.innerHTML = `<div class="alert-fb ok"><i class="bi bi-shield-check"></i><div><b>Nothing is deleted.</b> This business keeps its ${num(p.keeps.sales)} sales, ${num(p.keeps.products)} products, ${num(p.keeps.customers)} customers and all ${num(p.keeps.admins)} admin account(s), with their roles and permissions.<div class="small mt-1">Adds: ${p.modules_on.length ? esc(p.modules_on.join(', ')) : 'no new tools (already on)'}${p.new_categories.length ? ` · new categories: ${esc(p.new_categories.join(', '))}` : ''}${p.starter_services ? ` · ${p.starter_services} starter services (only if it has none)` : ''}${p.starter_products ? ` · ${p.starter_products} starter supply items (only if none exist)` : ''}.</div></div></div>
            <div class="form-check mt-2"><input class="form-check-input" type="checkbox" id="ot"><label class="form-check-label small">Also hide the tools of the old type (their data stays safe in the database)</label></div>
            ${t && t.theme ? '<div class="form-check"><input class="form-check-input" type="checkbox" id="oth"><label class="form-check-label small">Also switch to the new type’s colours</label></div>' : ''}${t && t.timezone ? `<div class="form-check"><input class="form-check-input" type="checkbox" id="otr"><label class="form-check-label small">Also use the new type’s time zone (${esc(t.timezone)})</label></div>` : ''}`;
        } catch (e) { box.innerHTML = `<div class="small text-danger">${esc(e.message)}</div>`; }
      };
      f('go').onclick = async e => {
        const go = e.currentTarget; const typeChanged = f('ty').value !== b.template; const cChanged = f('cur').value !== b.currency;
        if (cChanged && !(await confirmBox({ title: 'Change the currency?', message: `Existing amounts are <b>not converted</b>: a price of 100 ${esc(b.currency)} will simply read as 100 ${esc(f('cur').value)}. Only change it if the numbers are already in the new currency.`, confirmText: 'Change currency', danger: true }))) return;
        go.disabled = true; go.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving…';
        try {
          const body = { name: f('n').value, short_name: f('sn').value, tagline: f('tg').value, slug: f('sl').value, status: f('st').value, currency: f('cur').value, theme: { primary: f('c1').value, accent: f('c2').value }, settings: { has_website: f('hw').checked, website_enabled: f('hw').checked } };
          if (typeChanged) { body.template = f('ty').value; body.disable_old_modules = !!(m.el.querySelector('#ot') && m.el.querySelector('#ot').checked); body.apply_type_theme = !!(m.el.querySelector('#oth') && m.el.querySelector('#oth').checked); body.apply_type_region = !!(m.el.querySelector('#otr') && m.el.querySelector('#otr').checked); if (body.apply_type_theme) { const t = tpls.find(x => x.key === body.template); body.theme = { primary: t.theme.primary, accent: t.theme.accent }; } }
          const r = await put('/developer/businesses/' + b.id, body);
          ok(r.type_changed ? 'Business type changed' : 'Business updated', r.type_changed ? 'All existing data and admins were kept.' : ''); m.close(); load();
        } catch (er) { go.disabled = false; go.textContent = 'Save'; fail(er); }
      };
      f('del').onclick = () => { m.close(); deleteFlow(b); };
    }
    // ---------- safe deletion: preview -> backup -> typed confirmation + password ----------
    async function deleteFlow(b) {
      const m = openModal({ size: 'modal-lg', title: `Delete · ${esc(b.name)}`, body: skeleton(4, 36) });
      let pv; try { pv = await get(`/developer/businesses/${b.id}/delete-preview`); } catch (e) { m.close(); return fail(e); }
      const rows = Object.entries(pv.counts).sort((a, c) => c[1] - a[1]).map(([k, n]) => `<span class="pill">${esc(k.replace(/_/g, ' '))}: <b>${num(n)}</b></span>`).join(' ');
      m.el.querySelector('.modal-body').innerHTML = `<div class="alert-fb bad mb-3"><i class="bi bi-exclamation-octagon-fill"></i><div><b>This permanently deletes the business and all of its data.</b> It cannot be undone. Consider <b>suspending</b> it instead (Edit → Status) if you may need it again.</div></div>
        <div class="row g-2 mb-3 text-center"><div class="col-4"><div class="fb-card py-2"><div class="fw-bold">${num(pv.sales.count)}</div><div class="small muted">Sales (${esc(b.currency)} ${num(pv.sales.revenue)})</div></div></div><div class="col-4"><div class="fb-card py-2"><div class="fw-bold">${num(pv.total_rows)}</div><div class="small muted">Records in total</div></div></div><div class="col-4"><div class="fb-card py-2"><div class="fw-bold" style="color:${pv.unpaid.count ? 'var(--warning)' : 'inherit'}">${esc(b.currency)} ${num(pv.unpaid.amount)}</div><div class="small muted">Unpaid balances (${pv.unpaid.count})</div></div></div></div>
        <div class="mb-3 small">${rows || '<span class="muted">No data recorded.</span>'}</div>
        ${pv.unpaid.count ? `<div class="alert-fb mb-3"><i class="bi bi-hourglass-split"></i><span>Customers still owe this business money. That record will be lost.</span></div>` : ''}${pv.pending_payments ? '<div class="alert-fb bad mb-3"><i class="bi bi-credit-card"></i><span>A subscription payment is still in progress. Wait for it to finish first.</span></div>' : ''}
        <div class="row g-3 mb-3"><div class="col-md-6"><div class="small fw-bold mb-1">Accounts deleted with it (${pv.users_to_delete.length})</div>${pv.users_to_delete.map(u => `<div class="small">${esc(u.name)} <span class="muted">${esc(u.email)}</span></div>`).join('') || '<div class="small muted">None</div>'}</div><div class="col-md-6"><div class="small fw-bold mb-1">Accounts kept (also in other businesses): ${pv.users_kept.length}</div>${pv.users_kept.map(u => `<div class="small">${esc(u.name)} <span class="muted">${esc(u.email)}</span></div>`).join('')}</div></div>
        <div class="form-check form-switch mb-3"><input class="form-check-input" type="checkbox" id="du" checked><label class="form-check-label small">Also delete the accounts that belong only to this business</label></div>
        <div class="fb-card mb-3 d-flex align-items-center justify-content-between gap-2 flex-wrap"><div><b>Step 1 · Download a backup</b><div class="small muted">A full JSON copy of every record (no passwords). Strongly recommended.</div></div><button class="btn btn-soft" id="bk"><i class="bi bi-download me-1"></i>Download backup</button></div>
        <div class="fb-card"><b>Step 2 · Confirm</b><div class="row g-2 mt-1"><div class="col-md-6"><label class="form-label small">Type the web slug <code>${esc(b.slug)}</code></label><input class="form-control" id="cs" autocomplete="off"></div><div class="col-md-6"><label class="form-label small">Your developer password</label><input class="form-control" id="pw" type="password" autocomplete="current-password"></div></div><div class="form-check mt-2"><input class="form-check-input" type="checkbox" id="un"><label class="form-check-label small">I understand this cannot be undone</label></div></div>`;
      m.el.querySelector('.modal-footer')?.remove(); m.el.querySelector('.modal-content').insertAdjacentHTML('beforeend', '<div class="modal-footer"><button class="btn btn-soft" data-bs-dismiss="modal">Keep the business</button><button class="btn btn-danger-soft" id="xd" disabled><i class="bi bi-trash me-1"></i>Delete permanently</button></div>');
      const q = id => m.el.querySelector('#' + id); let backedUp = false;
      const gate = () => { q('xd').disabled = !(q('cs').value.trim().toLowerCase() === b.slug.toLowerCase() && q('pw').value && q('un').checked && !pv.pending_payments); };
      ['cs', 'pw', 'un'].forEach(i => { q(i).oninput = gate; q(i).onchange = gate; });
      q('bk').onclick = async e => { const btn = e.currentTarget; btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Preparing…'; try { const blob = await downloadBlob(`/developer/businesses/${b.id}/export`); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${b.slug}-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); backedUp = true; btn.innerHTML = '<i class="bi bi-check2 me-1"></i>Backup downloaded'; } catch (er) { fail(er); btn.innerHTML = '<i class="bi bi-download me-1"></i>Download backup'; } btn.disabled = false; };
      q('xd').onclick = async e => {
        if (!backedUp && !(await confirmBox({ title: 'Delete without a backup?', message: 'You have not downloaded a backup. Everything will be gone for good.', confirmText: 'Delete anyway', danger: true }))) return;
        const btn = e.currentTarget; btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Deleting…';
        try { const r = await api('/developer/businesses/' + b.id, { method: 'DELETE', body: { confirm_slug: q('cs').value, password: q('pw').value, understand: true, delete_users: q('du').checked } }); ok('Business deleted', `${r.deleted.name}: ${num(r.deleted.rows)} records removed.`); m.close(); load(); }
        catch (er) { btn.disabled = false; btn.innerHTML = '<i class="bi bi-trash me-1"></i>Delete permanently'; fail(er); }
      };
    }
    async function admins(b) {
      const m = openModal({ size: 'modal-lg', title: `Admins · ${esc(b.name)}`, body: skeleton(3, 40) });
      const draw = async () => {
        const rows = await get(`/developer/businesses/${b.id}/admins`);
        m.el.querySelector('.modal-body').innerHTML = `${rows.map(r => `<div class="feed-item"><span class="avatar">${esc(initials(r.name))}</span><div class="flex-grow-1"><div class="fw-semibold">${esc(r.name)} ${r.role === 'super_admin' ? pill('Super Admin', 'gold') : pill('Shopkeeper')} ${r.status === 'disabled' ? pill('Disabled', 'danger') : ''}</div><div class="small muted">${esc(r.email)} · ${r.last_login ? 'seen ' + ago(r.last_login) : 'never signed in'}</div></div><button class="btn btn-sm btn-soft" data-rp="${r.user_id}" data-n="${esc(r.name)}" data-e="${esc(r.email)}">Reset password</button><button class="btn btn-sm ${r.status === 'active' ? 'btn-danger-soft' : 'btn-soft'}" data-t="${r.id}" data-s="${r.status}">${r.status === 'active' ? 'Disable' : 'Enable'}</button></div>`).join('')}
        <hr><h6>Add a Super Admin</h6><div class="row g-2"><div class="col-md-6"><input class="form-control" id="an" placeholder="Full name"></div><div class="col-md-6"><input class="form-control" id="ae" type="email" placeholder="Email"></div><div class="col-md-6"><input class="form-control" id="ap" placeholder="Phone (optional)"></div><div class="col-md-6"><input class="form-control" id="aw" placeholder="Password (blank = auto)"></div></div><button class="btn btn-fb mt-3" id="addA">Add Super Admin</button><div class="small muted mt-2">If the email already exists (e.g. the founder runs two shops), the same account is linked — one login, both shops.</div>`;
        const q = s => m.el.querySelector(s);
        m.el.querySelectorAll('[data-rp]').forEach(x => x.onclick = async () => { try { const r = await post(`/developer/users/${x.dataset.rp}/reset-password`, {}); showPw(x.dataset.n, x.dataset.e, r.temp_password); } catch (e) { fail(e); } });
        m.el.querySelectorAll('[data-t]').forEach(x => x.onclick = async () => { try { await put('/developer/memberships/' + x.dataset.t, { status: x.dataset.s === 'active' ? 'disabled' : 'active' }); draw(); } catch (e) { fail(e); } });
        q('#addA').onclick = async () => { try { const r = await post(`/developer/businesses/${b.id}/admins`, { name: q('#an').value, email: q('#ae').value, phone: q('#ap').value, password: q('#aw').value }); ok('Super Admin added'); if (r.temp_password) showPw(q('#an').value, q('#ae').value, r.temp_password); draw(); load(); } catch (e) { fail(e); } };
      };
      try { await draw(); } catch (e) { m.close(); fail(e); }
    }
    el.querySelector('#new').onclick = create; await load();
  },

  async users(el) {
    el.innerHTML = `<div class="page-head"><div><h1>All users</h1><p>Every account on the platform.</p></div></div><div class="tbl-wrap"><table class="fb-table stack"><thead><tr><th>User</th><th>Access</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead><tbody id="r"></tbody></table></div>`;
    const load = async () => { const rows = await get('/developer/users'); el.querySelector('#r').innerHTML = rows.map(u => `<tr><td data-label="User"><div class="d-flex gap-2 align-items-center"><span class="avatar">${esc(initials(u.name))}</span><div class="text-start"><b>${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small></div></div></td><td data-label="Access">${u.is_developer ? pill('Developer', 'gold') : u.memberships.map(m => pill(`${m.short_name}: ${m.role === 'super_admin' ? 'Super' : 'Sub'}`, m.status === 'disabled' ? 'danger' : m.role === 'super_admin' ? 'gold' : '')).join(' ')}</td><td data-label="Last">${u.last_login ? ago(u.last_login) : 'never'}</td><td data-label="Status">${u.status === 'active' ? pill('Active', 'success') : pill('Disabled', 'danger')}</td><td class="nolabel"><div class="d-flex gap-1 justify-content-end"><button class="btn btn-sm btn-soft" data-e="${u.id}"><i class="bi bi-pencil"></i></button><button class="btn btn-sm btn-soft" data-r="${u.id}"><i class="bi bi-key"></i></button></div></td></tr>`).join('');
      el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const u = rows.find(x => x.id == b.dataset.e); const m = openModal({ size: 'modal-sm', title: 'Edit user', body: `<div class="mb-3"><label class="form-label">Name</label><input id="n" class="form-control" value="${esc(u.name)}"></div><div class="mb-3"><label class="form-label">Email</label><input id="e" class="form-control" value="${esc(u.email)}"></div><div class="mb-3"><label class="form-label">Phone</label><input id="p" class="form-control" value="${esc(u.phone || '')}"></div><label class="form-label">Status</label><select id="s" class="form-select"><option value="active">Active</option><option value="disabled" ${u.status === 'disabled' ? 'selected' : ''}>Disabled</option></select>`, footer: '<button class="btn btn-fb" id="go">Save</button>' }); m.el.querySelector('#go').onclick = async () => { const v = i => m.el.querySelector('#' + i).value; try { await put('/developer/users/' + u.id, { name: v('n'), email: v('e'), phone: v('p'), status: v('s') }); ok('User updated'); m.close(); load(); } catch (e) { fail(e); } }; });
      el.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { const u = rows.find(x => x.id == b.dataset.r); if (!(await confirmBox({ title: `Reset password for ${u.name}?`, message: 'A temporary password will be generated.', confirmText: 'Reset' }))) return; try { const r = await post(`/developer/users/${u.id}/reset-password`, {}); showPw(u.name, u.email, r.temp_password); } catch (e) { fail(e); } }); };
    await load();
  },

  async theme(el, ctx) {
    const t = await get('/auth/theme');
    el.innerHTML = `<div class="page-head"><div><h1>Platform theme</h1><p>The look of FBBMS itself: login page and the Developer console.</p></div><button class="btn btn-fb" id="sv">Save theme</button></div><div class="fb-card" style="max-width:640px"><div class="row g-3"><div class="col-12"><label class="form-label">Platform name</label><input id="nm" class="form-control" value="${esc(t.name)}"></div><div class="col-6"><label class="form-label">Primary colour</label><input type="color" id="c1" class="form-control form-control-color w-100" value="${esc(t.primary)}"></div><div class="col-6"><label class="form-label">Accent colour</label><input type="color" id="c2" class="form-control form-control-color w-100" value="${esc(t.accent)}"></div><div class="col-12"><label class="form-label">Default mode</label><select id="md" class="form-select"><option value="dark">Dark</option><option value="light" ${t.mode === 'light' ? 'selected' : ''}>Light</option></select></div><div class="col-12"><label class="form-label">Default language of the platform</label><select id="dl" class="form-select"><option value="en" ${(t.default_language || 'en') === 'en' ? 'selected' : ''}>English (default)</option><option value="sw" ${t.default_language === 'sw' ? 'selected' : ''}>Kiswahili</option></select><div class="small muted mt-1">Used on the sign-in page and for anyone whose business has no language set and who has not chosen their own.</div></div></div><div class="mt-3 small muted">Each business keeps its own brand colours (set per business). Preview applies as you pick.</div></div>`;
    const prev = () => applyTheme({ primary: el.querySelector('#c1').value, accent: el.querySelector('#c2').value });
    ['c1', 'c2'].forEach(i => el.querySelector('#' + i).oninput = prev);
    el.querySelector('#sv').onclick = async () => { try { const r = await put('/developer/theme', { name: el.querySelector('#nm').value, primary: el.querySelector('#c1').value, accent: el.querySelector('#c2').value, mode: el.querySelector('#md').value }); const dl = el.querySelector('#dl').value; await put('/developer/platform', { default_language: dl }); ctx.platformTheme = { ...r, default_language: dl }; ok('Theme saved'); ctx.applyLanguage && ctx.applyLanguage(); } catch (e) { fail(e); } };
  },

  async audit(el) {
    const st = { page: 1, limit: 60, q: '', business: '' }; const bs = await get('/developer/businesses');
    el.innerHTML = `<div class="page-head"><div><h1>Global audit</h1><p>Every important action on the platform.</p></div></div><div class="filters"><div class="search"><i class="bi bi-search"></i><input id="q" class="form-control" placeholder="Search…"></div><select id="b" class="form-select"><option value="">All businesses</option>${bs.map(b => `<option value="${b.id}">${esc(b.short_name)}</option>`).join('')}</select></div><div class="tbl-wrap"><table class="fb-table stack"><thead><tr><th>When</th><th>Business</th><th>Who</th><th>Action</th><th>Details</th></tr></thead><tbody id="r"></tbody></table></div><div class="pager" id="pg"></div>`;
    const load = async () => { const r = await get('/developer/audit', st); el.querySelector('#r').innerHTML = r.rows.map(a => `<tr><td data-label="When">${fmtDateTime(a.created_at)}</td><td data-label="Business">${esc(a.business || 'platform')}</td><td data-label="Who">${esc(a.user_name || 'system')}</td><td data-label="Action">${pill(a.action, 'gold')}</td><td data-label="Details" class="small" style="max-width:420px;word-break:break-word">${esc(detailText(a.details))}</td></tr>`).join('') || `<tr><td colspan="5">${empty('bi-journal', 'Nothing recorded')}</td></tr>`; pager(el.querySelector('#pg'), r, p => { st.page = p; load(); }); };
    el.querySelector('#b').onchange = e => { st.business = e.target.value; st.page = 1; load(); }; el.querySelector('#q').oninput = debounce(e => { st.q = e.target.value; st.page = 1; load(); }, 350); await load();
  }
};

/* =====================================================================================
   Developer console, part 2: AI settings, feature modules, API control, system, security
   ===================================================================================== */
const sw = (id, label, on, hint = '') => `<div class="form-check form-switch mb-2"><input class="form-check-input" type="checkbox" id="${id}" ${on ? 'checked' : ''}><label class="form-check-label fw-semibold" for="${id}">${esc(label)}</label>${hint ? `<div class="small muted">${esc(hint)}</div>` : ''}</div>`;
const kpi = (label, val, icon = 'bi-activity', c = 'var(--primary)', sub = '') => `<div class="col-6 col-lg-3"><div class="kpi" style="--c:${c}"><div class="lbl"><i class="bi ${icon} me-1"></i>${esc(label)}</div><div class="val">${val}</div>${sub ? `<div class="small muted">${esc(sub)}</div>` : ''}</div></div>`;
const bytes = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const dur = s => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return (d ? d + 'd ' : '') + (h ? h + 'h ' : '') + m + 'm'; };
const devCharts = [];
const killCharts = () => { while (devCharts.length) { try { devCharts.pop().destroy(); } catch (_) { /* gone */ } } };

Object.assign(views, {
  /* ---------------- AI settings ---------------- */
  async ai(el, ctx) {
    el.innerHTML = `<div class="page-head"><div><h1>AI settings</h1><p>Connect the AI provider once for the whole platform. The key is stored encrypted and is never shown again. Each business also needs the “AI business assistant” module switched on.</p></div></div><div id="o">${skeleton(4, 80)}</div>`;
    ctx.cleanup = killCharts;
    const load = async () => {
      const [c, u] = await Promise.all([get('/developer/ai'), get('/developer/ai/usage')]);
      const keyState = c.key_unreadable ? `<span class="pill danger">Saved key cannot be read — enter it again</span>` : c.key_set ? `<span class="pill success"><i class="bi bi-check2"></i> Key saved</span> <span class="small muted">${esc(c.key_mask)}</span>` : `<span class="pill warning">No key yet</span>`;
      el.querySelector('#o').innerHTML = `<div class="row g-3 mb-3">
        <div class="col-lg-6"><div class="fb-card h-100"><h3>Provider</h3><div class="card-sub">Any OpenAI-compatible chat API. Default: Groq with <b>openai/gpt-oss-20b</b>.</div>
          ${sw('en', 'AI assistant enabled platform-wide', c.enabled, 'Turn off to stop all AI calls immediately.')}
          <div class="row g-2"><div class="col-md-4"><label class="form-label">Provider</label><input class="form-control" id="pv" value="${esc(c.provider)}" placeholder="groq"></div>
          <div class="col-md-8"><label class="form-label">Model</label><input class="form-control" id="md" value="${esc(c.model)}" placeholder="openai/gpt-oss-20b"></div>
          <div class="col-12"><label class="form-label">API address (base URL)</label><input class="form-control" id="bu" value="${esc(c.base_url)}" placeholder="https://api.groq.com/openai/v1"></div>
          <div class="col-12"><label class="form-label">API key</label><div class="mb-1">${keyState}</div><input class="form-control" id="ky" type="password" autocomplete="new-password" placeholder="Paste a new key to replace it (leave empty to keep the saved one)"></div></div>
          <div class="d-flex gap-2 flex-wrap mt-3"><button class="btn btn-fb" id="sv"><i class="bi bi-save me-1"></i>Save</button><button class="btn btn-soft" id="ts"><i class="bi bi-lightning-charge me-1"></i>Test connection</button>${c.key_set ? '<button class="btn btn-danger-soft" id="ck">Remove key</button>' : ''}</div><div id="tr" class="mt-3"></div></div></div>
        <div class="col-lg-6"><div class="fb-card h-100"><h3>Behaviour & limits</h3><div class="card-sub">Keep costs predictable.</div><div class="row g-2">
          <div class="col-6"><label class="form-label">Temperature (0–1.5)</label><input type="number" step="0.1" min="0" max="1.5" class="form-control" id="tp" value="${esc(c.temperature)}"></div>
          <div class="col-6"><label class="form-label">Reasoning effort</label><select class="form-select" id="re">${['', 'low', 'medium', 'high'].map(v => `<option value="${v}" ${c.reasoning_effort === v ? 'selected' : ''}>${v || 'provider default'}</option>`).join('')}</select></div>
          <div class="col-6"><label class="form-label">Max answer tokens</label><input type="number" min="200" max="8000" class="form-control" id="mt" value="${esc(c.max_tokens)}"></div>
          <div class="col-6"><label class="form-label">Max tool rounds</label><input type="number" min="1" max="10" class="form-control" id="mr" value="${esc(c.max_rounds)}"></div>
          <div class="col-6"><label class="form-label">Questions per business / day</label><input type="number" min="1" class="form-control" id="dl" value="${esc(c.daily_limit_per_business)}"></div>
          <div class="col-6"><label class="form-label">Per user / minute</label><input type="number" min="1" max="60" class="form-control" id="pm" value="${esc(c.per_user_per_minute)}"></div>
          <div class="col-12"><label class="form-label">Extra instructions (optional, max 1000 chars)</label><textarea class="form-control" id="ei" rows="3" maxlength="1000" placeholder="e.g. Answer in the business owner's language when asked in Swahili.">${esc(c.extra_instructions)}</textarea></div></div>
          <div class="small muted mt-2"><i class="bi bi-shield-check me-1"></i>Answers come only from each business's own authorised data through fixed tools; nothing is invented.</div></div></div></div>
        <div class="row g-3 mb-3">${[['24 hours', u.last_24h], ['7 days', u.last_7d], ['30 days', u.last_30d]].map(([l, t]) => kpi('Calls · ' + l, num(t.calls), 'bi-chat-dots', 'var(--primary)', `${num(Number(t.prompt_tokens) + Number(t.completion_tokens))} tokens · ${num(t.errors)} errors · ${num(t.avg_ms)} ms avg`).replace('col-6 col-lg-3', 'col-12 col-md-4')).join('')}</div>
        <div class="row g-3"><div class="col-lg-5"><div class="fb-card h-100"><h3>Usage by business</h3><div class="card-sub">Last 30 days</div>${u.per_business.length ? '<div class="chart-box"><canvas id="cv"></canvas></div>' : empty('bi-robot', 'No AI usage yet')}</div></div>
        <div class="col-lg-7"><div class="fb-card h-100"><h3>Recent questions</h3><div class="card-sub">Latest 60 calls</div><div class="tbl-wrap" style="max-height:380px;overflow:auto"><table class="fb-table"><thead><tr><th>When</th><th>Business</th><th>By</th><th>Question</th><th class="num">Tokens</th><th>Result</th></tr></thead><tbody>${u.recent.map(r => `<tr><td>${fmtDateTime(r.created_at)}</td><td>${esc(r.business || '—')}</td><td>${esc(r.user_name || '—')}</td><td style="max-width:260px">${esc(String(r.question || r.kind || '').slice(0, 120))}</td><td class="num">${num(r.tokens)}</td><td>${r.status === 'error' ? pill('error', 'danger') + `<div class="small muted">${esc(String(r.error || '').slice(0, 80))}</div>` : pill(r.latency_ms + ' ms', 'success')}</td></tr>`).join('') || '<tr><td colspan="6" class="text-center muted">Nothing yet</td></tr>'}</tbody></table></div></div></div></div>`;
      const $ = s => el.querySelector(s);
      $('#sv').onclick = async () => {
        const body = { enabled: $('#en').checked, provider: $('#pv').value, model: $('#md').value, base_url: $('#bu').value, temperature: $('#tp').value, reasoning_effort: $('#re').value, max_tokens: $('#mt').value, max_rounds: $('#mr').value, daily_limit_per_business: $('#dl').value, per_user_per_minute: $('#pm').value, extra_instructions: $('#ei').value };
        if ($('#ky').value.trim()) body.api_key = $('#ky').value.trim();
        try { await put('/developer/ai', body); ok('AI settings saved'); load(); } catch (e) { fail(e); }
      };
      $('#ts').onclick = async () => {
        const b = $('#ts'); b.disabled = true; $('#tr').innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Contacting the provider…';
        try { const r = await post('/developer/ai/test'); $('#tr').innerHTML = r.ok ? `<div class="pill success">Connected</div> <span class="small">${esc(r.model)} · ${r.ms} ms${r.tokens ? ` · ${r.tokens} tokens` : ''} · reply “${esc(r.reply)}”</span>` : `<div class="pill danger">Failed</div> <span class="small">${esc(r.message)}${r.status ? ` (HTTP ${r.status})` : ''}</span>`; }
        catch (e) { $('#tr').innerHTML = `<span class="text-danger small">${esc(e.message)}</span>`; }
        b.disabled = false;
      };
      const ck = $('#ck'); if (ck) ck.onclick = async () => { if (!(await confirmBox({ title: 'Remove the AI key?', message: 'The assistant stops working until you enter a key again.', confirmText: 'Remove', danger: true }))) return; try { await put('/developer/ai', { clear_key: true }); ok('Key removed'); load(); } catch (e) { fail(e); } };
      killCharts();
      if (u.per_business.length) { const t = chartTheme(); Chart.defaults.color = t.text; devCharts.push(new Chart($('#cv'), { type: 'bar', data: { labels: u.per_business.map(b => b.business || 'unknown'), datasets: [{ label: 'Calls', data: u.per_business.map(b => Number(b.calls)), backgroundColor: PALETTE[0] }, { label: 'Errors', data: u.per_business.map(b => Number(b.errors || 0)), backgroundColor: PALETTE[3] }] }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: t.grid } }, x: { grid: { display: false } } } } })); }
    };
    await load();
  },

  /* ---------------- feature modules ---------------- */
  async modules(el, ctx) {
    el.innerHTML = `<div class="page-head"><div><h1>Feature modules</h1><p>Switch features on or off for each business. Super Admins only see what you enable.</p></div></div><div id="o">${skeleton(4, 60)}</div>`;
    const load = async () => {
      const [m, bs, gr] = await Promise.all([get('/developer/modules'), get('/developer/businesses'), get('/developer/groups')]);
      const info = Object.fromEntries(bs.map(b => [b.id, b]));
      el.querySelector('#o').innerHTML = `<div class="tbl-wrap"><table class="fb-table"><thead><tr><th>Business</th><th>Region</th><th>Branch group</th>${m.modules.map(x => `<th class="text-center" title="${esc(x.desc)}">${esc(x.label)}</th>`).join('')}</tr></thead><tbody>
        ${m.businesses.map(b => { const i = info[b.id] || {}; const tz = (i.settings && i.settings.timezone) || i.timezone || '—'; return `<tr><td><b>${esc(b.name)}</b><br>${b.status === 'suspended' ? pill('suspended', 'danger') : ''}<small class="muted">${esc(i.template || '')}</small></td>
          <td><small>${esc(tz)}<br>${esc(i.currency || '')}</small></td>
          <td><select class="form-select form-select-sm" data-g="${b.id}" style="min-width:140px"><option value="">— none —</option>${gr.groups.map(g => `<option value="${g.id}" ${(gr.businesses.find(x => x.id === b.id) || {}).group_id === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></td>
          ${m.modules.map(x => `<td class="text-center"><div class="form-check form-switch d-inline-block m-0"><input class="form-check-input" type="checkbox" data-b="${b.id}" data-k="${x.key}" ${b.enabled[x.key] ? 'checked' : ''}></div></td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
        <div class="fb-card mt-3"><h3>What each module does</h3><div class="row g-2 mt-1">${m.modules.map(x => `<div class="col-md-6"><div class="feed-item"><div class="flex-grow-1"><div class="fw-semibold">${esc(x.label)} ${x.default ? pill('on by default', 'success') : pill('off by default')}</div><div class="small muted">${esc(x.desc)}</div></div></div></div>`).join('')}</div></div>`;
      el.querySelectorAll('[data-k]').forEach(i => i.onchange = async () => { try { await put(`/developer/businesses/${i.dataset.b}/modules`, { modules: { [i.dataset.k]: i.checked } }); ok(i.checked ? 'Module enabled' : 'Module disabled'); } catch (e) { i.checked = !i.checked; fail(e); } });
      el.querySelectorAll('[data-g]').forEach(s => s.onchange = async () => { try { await put(`/developer/businesses/${s.dataset.g}/group`, { group_id: s.value || null }); ok('Branch group updated'); } catch (e) { fail(e); } });
    };
    await load();
  },

  /* ---------------- public API control ---------------- */
  async api(el, ctx) {
    el.innerHTML = `<div class="page-head"><div><h1>API & integrations</h1><p>Control the public API (<code>/api/v1</code>) that businesses use to connect their websites and apps.</p></div></div><div id="o">${skeleton(4, 70)}</div>`;
    const load = async () => {
      const [p, k, sys] = await Promise.all([get('/developer/api-policy'), get('/developer/api-keys'), get('/developer/system')]);
      const pol = p.policy; const tot = k.keys.reduce((a, x) => ({ r: a.r + Number(x.requests_24h), e: a.e + Number(x.errors_24h) }), { r: 0, e: 0 });
      el.querySelector('#o').innerHTML = `<div class="row g-3 mb-3">${kpi('API requests · 24h', num(sys.counts.api_requests_24h), 'bi-arrow-left-right')}${kpi('Errors from keys · 24h', num(tot.e), 'bi-exclamation-octagon', 'var(--danger)', tot.r ? Math.round(tot.e / tot.r * 100) + '% of key traffic' : '')}${kpi('Active keys', num(k.keys.filter(x => x.status === 'active').length), 'bi-key', 'var(--success)', `of ${k.keys.length}`)}${kpi('Webhooks', num(k.webhooks.length), 'bi-broadcast', 'var(--info,#56a8ff)', `${k.webhooks.filter(h => h.failure_count > 0).length} with failures`)}</div>
        <div class="fb-card mb-3"><h3>Platform policy</h3><div class="card-sub">Applies to every business.</div>${sw('pe', 'Public API enabled', pol.enabled, 'Off = every key stops working at once.')}
          <div class="row g-2"><div class="col-md-4"><label class="form-label">Default rate limit (req/min)</label><input type="number" class="form-control" id="rl" min="10" max="1000" value="${esc(pol.default_rate_limit)}"></div><div class="col-md-4"><label class="form-label">Max keys per business</label><input type="number" class="form-control" id="mk" min="1" max="100" value="${esc(pol.max_keys_per_business)}"></div><div class="col-md-4"><label class="form-label">Max webhooks per business</label><input type="number" class="form-control" id="mw" min="0" max="50" value="${esc(pol.max_webhooks_per_business)}"></div></div>
          <div class="d-flex flex-wrap gap-2 mt-3 align-items-center"><button class="btn btn-fb" id="sv">Save policy</button><span class="small muted">Scopes: ${(Array.isArray(p.scopes) ? p.scopes : Object.keys(p.scopes || {})).map(s => `<code>${esc(s)}</code>`).join(' ')}</span></div></div>
        <div class="fb-card mb-3"><h3>API keys</h3><div class="card-sub">Keys are created by each business's Super Admin; you can limit or revoke any of them.</div><div class="tbl-wrap"><table class="fb-table"><thead><tr><th>Key</th><th>Business</th><th>Scopes / origins</th><th class="num">24h</th><th class="num">Total</th><th>Last used</th><th>Rate</th><th></th></tr></thead><tbody>
          ${k.keys.map(x => `<tr class="${x.status !== 'active' ? 'voided' : ''}"><td><b>${esc(x.name)}</b><br><code class="small">${esc(x.key_prefix)}…</code> ${x.status === 'active' ? pill('active', 'success') : pill(x.status, 'danger')}</td><td>${esc(x.business)}</td><td class="small">${x.scopes.map(s => pill(s)).join(' ')}<div class="muted">${x.allowed_origins.length ? esc(x.allowed_origins.join(', ')) : 'any origin'}</div></td><td class="num">${num(x.requests_24h)}${Number(x.errors_24h) ? `<br><small class="text-danger">${x.errors_24h} err</small>` : ''}</td><td class="num">${num(x.request_count)}</td><td>${x.last_used_at ? ago(x.last_used_at) : 'never'}</td>
            <td><input type="number" min="10" max="1000" class="form-control form-control-sm" style="width:80px" data-r="${x.id}" value="${esc(x.rate_limit)}"></td><td class="text-end"><button class="btn btn-sm ${x.status === 'active' ? 'btn-danger-soft' : 'btn-soft'}" data-s="${x.id}" data-st="${x.status}">${x.status === 'active' ? 'Revoke' : 'Re-activate'}</button></td></tr>`).join('') || '<tr><td colspan="8" class="text-center muted">No API keys yet</td></tr>'}</tbody></table></div></div>
        <div class="fb-card"><h3>Webhooks</h3><div class="card-sub">Signed event deliveries to external URLs.</div><div class="tbl-wrap"><table class="fb-table"><thead><tr><th>URL</th><th>Business</th><th>Events</th><th>Last delivery</th><th class="num">Failures</th><th></th></tr></thead><tbody>
          ${k.webhooks.map(h => `<tr class="${h.status !== 'active' ? 'voided' : ''}"><td style="max-width:280px;word-break:break-all"><small>${esc(h.url)}</small></td><td>${esc(h.business)}</td><td class="small">${h.events.map(e => pill(e)).join(' ')}</td><td>${h.last_status ? pill('HTTP ' + h.last_status, h.last_status < 300 ? 'success' : 'danger') : '<span class="muted">never</span>'}</td><td class="num">${h.failure_count}</td><td class="text-end"><button class="btn btn-sm btn-soft" data-w="${h.id}" data-st="${h.status}">${h.status === 'active' ? 'Disable' : 'Enable'}</button></td></tr>`).join('') || '<tr><td colspan="6" class="text-center muted">No webhooks</td></tr>'}</tbody></table></div></div>`;
      const $ = s => el.querySelector(s);
      $('#sv').onclick = async () => { try { await put('/developer/api-policy', { enabled: $('#pe').checked, default_rate_limit: $('#rl').value, max_keys_per_business: $('#mk').value, max_webhooks_per_business: $('#mw').value }); ok('API policy saved'); load(); } catch (e) { fail(e); } };
      el.querySelectorAll('[data-s]').forEach(b => b.onclick = async () => { const revoke = b.dataset.st === 'active'; if (revoke && !(await confirmBox({ title: 'Revoke this key?', message: 'Any site using it stops working immediately. You can re-activate it later.', confirmText: 'Revoke', danger: true }))) return; try { await put('/developer/api-keys/' + b.dataset.s, { status: revoke ? 'revoked' : 'active', rate_limit: el.querySelector(`[data-r="${b.dataset.s}"]`).value }); ok(revoke ? 'Key revoked' : 'Key re-activated'); load(); } catch (e) { fail(e); } });
      el.querySelectorAll('[data-r]').forEach(i => i.onchange = async () => { const row = k.keys.find(x => x.id == i.dataset.r); try { await put('/developer/api-keys/' + i.dataset.r, { status: row.status, rate_limit: i.value }); ok('Rate limit updated'); } catch (e) { fail(e); } });
      el.querySelectorAll('[data-w]').forEach(b => b.onclick = async () => { try { await put('/developer/webhooks/' + b.dataset.w, { status: b.dataset.st === 'active' ? 'disabled' : 'active' }); load(); } catch (e) { fail(e); } });
    };
    await load();
  },

  /* ---------------- system, maintenance, backups, groups ---------------- */
  async system(el, ctx) {
    el.innerHTML = `<div class="page-head"><div><h1>System & backups</h1><p>Server health, maintenance mode, database backups and branch groups.</p></div><button class="btn btn-soft" id="rf"><i class="bi bi-arrow-repeat me-1"></i>Refresh</button></div><div id="o">${skeleton(5, 70)}</div>`;
    const load = async () => {
      const [s, g] = await Promise.all([get('/developer/system'), get('/developer/groups')]);
      const sv = s.server, c = s.counts, sc = s.scheduler, bk = s.backup;
      const svc = (n, on, bad = false) => `<span class="pill ${on ? 'success' : bad ? 'danger' : 'warning'} me-1 mb-1">${on ? '✓' : '✗'} ${n}</span>`;
      el.querySelector('#o').innerHTML = `${s.platform.maintenance ? '<div class="alert alert-warning"><i class="bi bi-cone-striped me-2"></i><b>Maintenance mode is ON.</b> Shop users see a notice; only you can sign in to businesses.</div>' : ''}
        <div class="row g-3 mb-3">${kpi('Uptime', dur(sv.uptime_s), 'bi-clock-history', 'var(--success)', sv.node + ' · ' + sv.env)}${kpi('Memory', sv.rss_mb + ' MB', 'bi-memory', 'var(--primary)', 'heap ' + sv.heap_mb + ' MB')}${kpi('Database', sv.db_latency_ms + ' ms', 'bi-database', 'var(--primary)', 'round-trip')}${kpi('Server errors (5xx)', num(s.errors.total_5xx), 'bi-bug', s.errors.total_5xx ? 'var(--danger)' : 'var(--success)', 'since start')}</div>
        <div class="row g-3 mb-3"><div class="col-lg-6"><div class="fb-card h-100"><h3>Platform</h3><div class="card-sub">Counts & services</div><div class="row text-center g-2 mb-3">${[['Businesses', c.businesses], ['Users', c.users], ['Sales', c.sales], ['Products', c.products], ['Customers', c.customers], ['Live sessions', c.active_sessions], ['API req · 24h', c.api_requests_24h], ['AI calls · 24h', c.ai_calls_24h], ['Failed logins · 24h', c.failed_logins_24h]].map(([l, v]) => `<div class="col-4"><div class="fw-bold">${num(v)}</div><div class="small muted">${l}</div></div>`).join('')}</div>
          <div>${svc('Email (SMTP)', s.services.email)}${svc('Image uploads', s.services.images)}${svc('AI provider', s.services.ai)}${svc('JWT secret strong', s.services.jwt_secret_ok, true)}${svc('Scheduler', sc.enabled)}</div>
          <div class="small muted mt-2">Scheduler: ${sc.enabled ? 'running' : 'disabled'} · runs ${sc.runs}${sc.last_run ? ' · last ' + ago(sc.last_run) : ''}${sc.last_error ? ` · <span class="text-danger">last error: ${esc(sc.last_error)}</span>` : ''}</div></div></div>
        <div class="col-lg-6"><div class="fb-card h-100"><h3>Maintenance mode</h3><div class="card-sub">Quick toggle. For schedule, scope and the animated window, open the <a href="#/dev-maintenance">Maintenance</a> menu.</div>${sw('mm', 'Maintenance mode', s.platform.maintenance)}<label class="form-label">Message shown to users</label><textarea class="form-control" id="mmsg" rows="2" maxlength="300">${esc(s.platform.maintenance_message)}</textarea><button class="btn btn-fb mt-3" id="mms">Save</button></div></div></div>
        <div class="fb-card mb-3"><h3>Recent server errors</h3><div class="card-sub">Last 25 5xx responses (cleared on restart)</div>${s.errors.recent.length ? `<div class="tbl-wrap"><table class="fb-table"><thead><tr><th>When</th><th>Request</th><th>Message</th></tr></thead><tbody>${s.errors.recent.map(e => `<tr><td>${fmtDateTime(e.at)}</td><td><code>${esc(e.method)} ${esc(e.path)}</code></td><td>${esc(e.message)}</td></tr>`).join('')}</tbody></table></div>` : empty('bi-emoji-smile', 'No errors recorded')}</div>
        <div class="fb-card mb-3"><div class="d-flex justify-content-between flex-wrap gap-2 align-items-start"><div><h3>Backups</h3><div class="card-sub">Compressed SQL snapshots of every table.</div></div><button class="btn btn-fb" id="bkr"><i class="bi bi-cloud-arrow-down me-1"></i>Back up now</button></div>
          <div class="row g-2 align-items-end mb-3"><div class="col-12 col-md-4">${sw('be', 'Automatic daily backup', bk.settings.enabled)}</div><div class="col-6 col-md-2"><label class="form-label">At hour (server time)</label><input type="number" min="0" max="23" class="form-control" id="bh" value="${esc(bk.settings.hour)}"></div><div class="col-6 col-md-2"><label class="form-label">Keep newest</label><input type="number" min="1" max="60" class="form-control" id="bn" value="${esc(bk.settings.keep)}"></div><div class="col-12 col-md-2"><button class="btn btn-soft w-100" id="bks">Save</button></div></div>
          ${bk.files.length ? `<div class="tbl-wrap"><table class="fb-table"><thead><tr><th>File</th><th>Created</th><th class="num">Size</th><th></th></tr></thead><tbody>${bk.files.map(f => `<tr><td><code>${esc(f.name)}</code></td><td>${fmtDateTime(f.created_at)}</td><td class="num">${bytes(f.size)}</td><td class="text-end"><button class="btn btn-sm btn-soft" data-d="${esc(f.name)}"><i class="bi bi-download"></i></button> <button class="btn btn-sm btn-danger-soft" data-x="${esc(f.name)}"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody></table></div>` : empty('bi-archive', 'No backups yet', 'Click “Back up now” to create the first one.')}
          <div class="small muted mt-2">Store a copy off the server too. Backups contain customer data — keep them private.</div></div>
        <div class="fb-card"><h3>Branch groups</h3><div class="card-sub">Group businesses that are branches of one company so their Super Admins can compare performance and transfer stock.</div>
          ${g.groups.map(x => `<div class="feed-item"><div class="flex-grow-1"><div class="fw-semibold">${esc(x.name)}</div><div class="small muted">${x.businesses.length ? x.businesses.map(b => esc(b.short_name)).join(', ') : 'no businesses yet'}</div></div><button class="btn btn-sm btn-danger-soft" data-gd="${x.id}">Delete</button></div>`).join('') || '<div class="muted small mb-2">No groups yet.</div>'}
          <div class="row g-2 mt-2"><div class="col-md-6"><input class="form-control" id="gn" placeholder="New group name, e.g. ZanLux Branches"></div><div class="col-md-3"><button class="btn btn-fb w-100" id="ga">Create group</button></div></div>
          <div class="small muted mt-2">Assign businesses to a group from the “Feature modules” page.</div></div>`;
      const $ = s => el.querySelector(s);
      $('#mms').onclick = async () => { const on = $('#mm').checked; if (on && !(await confirmBox({ title: 'Switch maintenance mode ON?', message: 'Everyone except Developers will be blocked from the businesses until you switch it off.', confirmText: 'Switch on', danger: true }))) return; try { await put('/developer/platform', { maintenance: on, maintenance_message: $('#mmsg').value }); ok(on ? 'Maintenance mode ON' : 'Maintenance mode OFF'); load(); } catch (e) { fail(e); } };
      $('#bkr').onclick = async () => { const b = $('#bkr'); b.disabled = true; b.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Working…'; try { const r = await post('/developer/backups/run'); ok('Backup created', r.name || ''); load(); } catch (e) { fail(e); b.disabled = false; } };
      $('#bks').onclick = async () => { try { await put('/developer/backups/settings', { enabled: $('#be').checked, hour: $('#bh').value, keep: $('#bn').value }); ok('Backup settings saved'); } catch (e) { fail(e); } };
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { try { const r = await fetch(`${API_BASE}/developer/backups/${encodeURIComponent(b.dataset.d)}`, { headers: { Authorization: 'Bearer ' + session.token } }); if (!r.ok) throw new Error('Download failed'); const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = b.dataset.d; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } catch (e) { fail(e); } });
      el.querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if (!(await confirmBox({ title: 'Delete this backup?', message: esc(b.dataset.x), confirmText: 'Delete', danger: true }))) return; try { await del('/developer/backups/' + encodeURIComponent(b.dataset.x)); load(); } catch (e) { fail(e); } });
      el.querySelectorAll('[data-gd]').forEach(b => b.onclick = async () => { if (!(await confirmBox({ title: 'Delete this group?', message: 'Businesses stay; they just stop being linked as branches.', confirmText: 'Delete', danger: true }))) return; try { await del('/developer/groups/' + b.dataset.gd); load(); } catch (e) { fail(e); } });
      $('#ga').onclick = async () => { try { await post('/developer/groups', { name: $('#gn').value }); ok('Group created'); load(); } catch (e) { fail(e); } };
    };
    el.querySelector('#rf').onclick = () => load().catch(fail);
    await load();
  },

  /* ---------------- security & sessions ---------------- */
  async security(el, ctx) {
    el.innerHTML = `<div class="page-head"><div><h1>Security & sessions</h1><p>Sign-in activity across the platform. Sign users out of every device if an account looks compromised.</p></div></div><div id="o">${skeleton(4, 70)}</div>`;
    const load = async () => {
      const [s, users] = await Promise.all([get('/developer/security'), get('/developer/users')]);
      el.querySelector('#o').innerHTML = `<div class="row g-3 mb-3"><div class="col-lg-6"><div class="fb-card h-100"><h3>Failed sign-ins</h3><div class="card-sub">Most recent 40</div>${s.failed.length ? `<div class="tbl-wrap" style="max-height:340px;overflow:auto"><table class="fb-table"><thead><tr><th>When</th><th>Email</th><th>IP</th><th>Reason</th></tr></thead><tbody>${s.failed.map(f => `<tr><td>${fmtDateTime(f.created_at)}</td><td>${esc(f.email || '—')}</td><td><code>${esc(f.ip || '')}</code></td><td>${esc(f.note || '')}</td></tr>`).join('')}</tbody></table></div>` : empty('bi-shield-check', 'No failed sign-ins')}</div></div>
        <div class="col-lg-6"><div class="fb-card h-100"><h3>Recent successful sign-ins</h3><div class="card-sub">Most recent 40</div><div class="tbl-wrap" style="max-height:340px;overflow:auto"><table class="fb-table"><thead><tr><th>When</th><th>User</th><th>IP</th><th>Device</th></tr></thead><tbody>${s.recent_ok.map(f => `<tr><td>${fmtDateTime(f.created_at)}</td><td>${esc(f.name)}<br><small class="muted">${esc(f.email)}</small></td><td><code>${esc(f.ip || '')}</code></td><td class="small">${esc(String(f.user_agent || '').slice(0, 60))}</td></tr>`).join('')}</tbody></table></div></div></div></div>
        <div class="fb-card"><h3>Accounts</h3><div class="card-sub">Look at a user's devices or sign them out everywhere.</div><div class="tbl-wrap"><table class="fb-table stack"><thead><tr><th>User</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead><tbody>${users.map(u => `<tr><td data-label="User"><div class="d-flex gap-2 align-items-center"><span class="avatar">${esc(initials(u.name))}</span><div class="text-start"><b>${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small></div></div></td><td data-label="Last">${u.last_login ? ago(u.last_login) : 'never'}</td><td data-label="Status">${u.status === 'active' ? pill('active', 'success') : pill(u.status, 'danger')}${u.is_developer ? ' ' + pill('developer', 'gold') : ''}</td><td class="text-end"><button class="btn btn-sm btn-soft" data-l="${u.id}">Devices & history</button> <button class="btn btn-sm btn-danger-soft" data-r="${u.id}" data-n="${esc(u.name)}">Sign out everywhere</button></td></tr>`).join('')}</tbody></table></div></div>`;
      el.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { if (!(await confirmBox({ title: `Sign ${b.dataset.n} out everywhere?`, message: 'All their devices must sign in again.', confirmText: 'Sign out', danger: true }))) return; try { const r = await post(`/developer/users/${b.dataset.r}/revoke-sessions`); ok('Signed out', `${r.revoked} session(s) ended`); } catch (e) { fail(e); } });
      el.querySelectorAll('[data-l]').forEach(b => b.onclick = async () => {
        const m = openModal({ size: 'modal-lg', title: 'Devices & sign-in history', body: skeleton(4, 30) });
        try { const r = await get(`/developer/users/${b.dataset.l}/logins`); m.el.querySelector('.modal-body').innerHTML = `<h6>Sessions</h6><div class="tbl-wrap mb-3"><table class="fb-table"><thead><tr><th>Device</th><th>IP</th><th>Started</th><th>Last seen</th><th></th></tr></thead><tbody>${r.sessions.map(x => `<tr><td>${esc(x.device || '—')}</td><td><code>${esc(x.ip || '')}</code></td><td>${fmtDateTime(x.created_at)}</td><td>${x.last_seen ? ago(x.last_seen) : '—'}</td><td>${x.revoked ? pill('ended') : pill('active', 'success')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted text-center">None</td></tr>'}</tbody></table></div><h6>Sign-in history</h6><div class="tbl-wrap"><table class="fb-table"><thead><tr><th>When</th><th>Result</th><th>IP</th><th>Device</th><th>Note</th></tr></thead><tbody>${r.history.map(x => `<tr><td>${fmtDateTime(x.created_at)}</td><td>${x.success ? pill('ok', 'success') : pill('failed', 'danger')}</td><td><code>${esc(x.ip || '')}</code></td><td class="small">${esc(String(x.user_agent || '').slice(0, 50))}</td><td>${esc(x.note || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted text-center">None</td></tr>'}</tbody></table></div>`; }
        catch (e) { m.close(); fail(e); }
      });
    };
    await load();
  }
});

/* Overview: add a "details" shortcut per business (health snapshot from /developer/businesses/:id/stats) */
const baseOverview = views.overview;
views.overview = async function (el, ctx) {
  await baseOverview(el, ctx);
  el.querySelectorAll('[data-open]').forEach(btn => {
    if (btn.parentElement.querySelector('[data-stats]')) return;
    const b = document.createElement('button'); b.className = 'btn btn-sm btn-soft ms-1'; b.dataset.stats = btn.dataset.open; b.title = 'Activity snapshot'; b.innerHTML = '<i class="bi bi-activity"></i>';
    b.onclick = async e => { e.stopPropagation(); try { const s = await get(`/developer/businesses/${b.dataset.stats}/stats`); const m = openModal({ size: 'modal-sm', title: 'Activity snapshot', body: [['Sales · 30 days', num(s.sales_30d)], ['Active users · 7 days', num(s.active_users_7d)], ['Last sale', s.last_sale ? ago(s.last_sale) : 'never'], ['Customers', num(s.customers)], ['Suppliers', num(s.suppliers)], ['API requests · 24h', num(s.api_24h)], ['AI questions · 24h', num(s.ai_24h)], ['Unread alerts', num(s.unread_alerts)]].map(([l, v]) => `<div class="d-flex justify-content-between py-1 border-bottom"><span class="muted">${l}</span><b>${v}</b></div>`).join('') }); void m; } catch (err) { fail(err); } };
    btn.insertAdjacentElement('afterend', b);
  });
};

views.billing = devBilling;

/* ---------------- dedicated Maintenance control centre ---------------- */
  views.maintenance = async function(el, ctx) {
    // Extra top padding so the seasonal garland does not cover the page title
    el.innerHTML = `<div class="page-head" style="padding-top:max(12px,env(safe-area-inset-top))"><div><h1><i class="bi bi-cone-striped me-2"></i>Maintenance</h1><p>Schedule platform maintenance, choose who is paused, and reassure users that their data stays safe.</p></div><button class="btn btn-soft" id="rf"><i class="bi bi-arrow-repeat me-1"></i>Refresh</button></div><div id="o">${skeleton(5, 70)}</div>`;
    const $ = s => el.querySelector(s);
    const toLocalInput = iso => {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      // Reject obvious sentinel / epoch-ish values that look like "00:00 empty"
      if (d.getTime() < 86400000) return '';
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    const readLocal = id => {
      const v = $(id).value;
      if (!v) return null;
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) return null;
      return d.toISOString();
    };
    const tzLabel = (() => {
      try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time'; } catch { return 'local time'; }
    })();
    const load = async () => {
      let p, st;
      try {
        p = await get('/developer/platform');
        st = await get('/developer/platform/status').catch(() => null);
      } catch (e) { el.querySelector('#o').innerHTML = `<div class="alert alert-danger">${esc(e.message)}</div>`; return; }
      const active = st ? st.active : !!p.maintenance;
      const statusBanner = active
        ? `<div class="alert alert-warning d-flex align-items-start gap-2"><i class="bi bi-cone-striped fs-4"></i><div><b>Maintenance is currently ACTIVE.</b><div class="small mt-1">${esc(p.maintenance_message || '')}</div>${p.stop_admins !== false ? '<div class="small">Shop users &amp; admins (except Developers) see the maintenance window.</div>' : ''}${p.stop_websites !== false ? '<div class="small">Public websites &amp; API are paused.</div>' : ''}</div></div>`
        : `<div class="alert alert-success d-flex align-items-start gap-2"><i class="bi bi-check-circle fs-4"></i><div><b>Platform is live.</b> No maintenance window is showing to users.</div></div>`;
      el.querySelector('#o').innerHTML = `${statusBanner}
        <div class="row g-3">
          <div class="col-lg-7">
            <div class="fb-card">
              <h3>Schedule &amp; message</h3>
              <div class="card-sub">Times use your browser timezone (<b>${esc(tzLabel)}</b>). Leave schedule empty to start/stop only with the switch. Users are never logged out.</div>
              <div class="row g-3">
                <div class="col-12">
                  <div class="form-check form-switch mb-2">
                    <input class="form-check-input" type="checkbox" id="mm-on" ${p.maintenance ? 'checked' : ''}>
                    <label class="form-check-label fw-semibold" for="mm-on">Maintenance mode enabled</label>
                  </div>
                  <div class="small muted">When enabled (or during a schedule window), the rules on the right apply.</div>
                </div>
                <div class="col-md-6"><label class="form-label">Starts at <span class="muted">(optional)</span></label><input type="datetime-local" class="form-control" id="mm-start" value="${toLocalInput(p.schedule_start)}"></div>
                <div class="col-md-6"><label class="form-label">Ends at <span class="muted">(optional)</span></label><input type="datetime-local" class="form-control" id="mm-end" value="${toLocalInput(p.schedule_end)}"></div>
                <div class="col-md-6"><label class="form-label">Countdown target</label><input type="datetime-local" class="form-control" id="mm-est" value="${toLocalInput(p.estimated_end || p.schedule_end)}"><div class="form-text">Live countdown on the maintenance window. Defaults to “Ends at” if left empty.</div></div>
                <div class="col-md-6 d-flex align-items-end"><button type="button" class="btn btn-soft w-100" id="mm-clear-sched"><i class="bi bi-x-circle me-1"></i>Clear schedule times</button></div>
                <div class="col-12"><label class="form-label">Title</label><input class="form-control" id="mm-title" maxlength="120" value="${esc(p.maintenance_title || 'We will be right back')}"></div>
                <div class="col-12"><label class="form-label">Message to users</label><textarea class="form-control" id="mm-msg" rows="3" maxlength="500">${esc(p.maintenance_message || '')}</textarea><div class="form-text">Reassure them that data is safe. Max 500 characters.</div></div>
              </div>
            </div>
          </div>
          <div class="col-lg-5">
            <div class="fb-card mb-3">
              <h3>What to pause</h3>
              <div class="card-sub">Developers always keep full access. Nobody is force-logged-out.</div>
              <div class="form-check form-switch mb-3">
                <input class="form-check-input" type="checkbox" id="mm-admins" ${p.stop_admins !== false ? 'checked' : ''}>
                <label class="form-check-label" for="mm-admins"><b>Admins &amp; staff</b><div class="small muted">All non-developer users see the full maintenance window and cannot use the app until it ends.</div></label>
              </div>
              <div class="form-check form-switch mb-3">
                <input class="form-check-input" type="checkbox" id="mm-web" ${p.stop_websites !== false ? 'checked' : ''}>
                <label class="form-check-label" for="mm-web"><b>Websites &amp; public API</b><div class="small muted">Customer sites (e.g. ZanLux) and API keys receive a 503 maintenance response.</div></label>
              </div>
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" id="mm-soft" ${p.soft_notice ? 'checked' : ''}>
                <label class="form-check-label" for="mm-soft"><b>Soft notice only</b><div class="small muted">Show a banner but do not block anyone. Useful for planned windows that have not started yet.</div></label>
              </div>
            </div>
            <div class="fb-card">
              <h3>Data safety</h3>
              <ul class="small mb-3 ps-3">
                <li>No automatic logout — sessions stay valid.</li>
                <li>Business records, sales, stock and uploads are never modified by maintenance mode.</li>
                <li>Only Developers can change this screen while mode is on.</li>
                <li>When the window ends (or you switch it off), the overlay clears itself within about 30 seconds.</li>
              </ul>
              <div class="d-grid gap-2">
                <button class="btn btn-fb" id="mm-save"><i class="bi bi-check2 me-1"></i>Save maintenance settings</button>
                <button class="btn btn-outline-warning" id="mm-preview"><i class="bi bi-eye me-1"></i>Preview window (this browser)</button>
                <button class="btn btn-soft text-danger" id="mm-off" ${!active && !p.maintenance ? 'disabled' : ''}><i class="bi bi-x-circle me-1"></i>End maintenance now</button>
              </div>
            </div>
          </div>
        </div>`;
      $('#rf').onclick = () => load();
      $('#mm-clear-sched').onclick = () => { $('#mm-start').value = ''; $('#mm-end').value = ''; $('#mm-est').value = ''; };
      // Keep countdown in sync with end when end changes and countdown is empty or equal to old end
      $('#mm-end').onchange = () => { if (!$('#mm-est').value && $('#mm-end').value) $('#mm-est').value = $('#mm-end').value; };
      $('#mm-soft').onchange = e => {
        if (e.target.checked) { $('#mm-admins').checked = false; $('#mm-web').checked = false; }
      };
      $('#mm-admins').onchange = e => { if (e.target.checked) $('#mm-soft').checked = false; };
      $('#mm-web').onchange = e => { if (e.target.checked) $('#mm-soft').checked = false; };
      $('#mm-save').onclick = async () => {
        const on = $('#mm-on').checked;
        const stopA = $('#mm-admins').checked;
        const stopW = $('#mm-web').checked;
        const soft = $('#mm-soft').checked;
        const startIso = readLocal('#mm-start');
        const endIso = readLocal('#mm-end');
        let estIso = readLocal('#mm-est');
        if (!estIso && endIso) estIso = endIso;
        if (startIso && endIso && Date.parse(endIso) <= Date.parse(startIso)) {
          return fail(new Error('“Ends at” must be after “Starts at”. Clear the times or fix the window.'));
        }
        if (on && !stopA && !stopW && !soft) {
          return fail(new Error('Choose at least one of: Admins & staff, Websites, or Soft notice — or switch maintenance off.'));
        }
        if (on && (stopA || stopW) && !(await confirmBox({
          title: 'Enable maintenance?',
          message: 'Users will see a professional maintenance window. <b>They are not logged out</b> and their data stays safe. Developers keep full access.',
          confirmText: 'Save & apply',
          danger: true
        }))) return;
        const body = {
          maintenance: on,
          maintenance_title: $('#mm-title').value.trim(),
          maintenance_message: $('#mm-msg').value.trim(),
          schedule_start: startIso,
          schedule_end: endIso,
          estimated_end: estIso,
          stop_admins: stopA,
          stop_websites: stopW,
          soft_notice: soft && !stopA && !stopW
        };
        const btn = $('#mm-save'); btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving…';
        try {
          await put('/developer/platform', body);
          ok(on ? 'Maintenance settings saved — mode is ON' : 'Maintenance settings saved');
          try { const mo = await import('../maintenance-overlay.js'); mo.check(); } catch (_) {}
          load();
        } catch (e) { fail(e); btn.disabled = false; btn.innerHTML = '<i class="bi bi-check2 me-1"></i>Save maintenance settings'; }
      };
      $('#mm-off').onclick = async () => {
        if (!(await confirmBox({ title: 'End maintenance now?', message: 'The maintenance window will clear for all users within about 30 seconds. Schedule times will also be cleared.', confirmText: 'End now' }))) return;
        try {
          await put('/developer/platform', { maintenance: false, schedule_start: null, schedule_end: null, estimated_end: null, soft_notice: false });
          ok('Maintenance ended');
          try { const mo = await import('../maintenance-overlay.js'); mo.check(); } catch (_) {}
          load();
        } catch (e) { fail(e); }
      };
      $('#mm-preview').onclick = async () => {
        try {
          const mo = await import('../maintenance-overlay.js');
          const est = readLocal('#mm-est') || readLocal('#mm-end') || new Date(Date.now() + 3600000).toISOString();
          mo.showFromError({
            active: true,
            stop_admins: true,
            title: $('#mm-title').value.trim() || 'We will be right back',
            message: $('#mm-msg').value.trim() || 'Preview of the maintenance window.',
            estimated_end: est
          });
          ok('Preview shown — it will clear on the next status poll, or refresh the page.');
        } catch (e) { fail(e); }
      };
    };
    load();
  }
