import { get, post, put, del } from '../api.js';
import { esc, money, fmtDate, openModal, confirmBox, fail, ok, pill, empty, skeleton, debounce, resizeImage } from '../ui.js';
import { busy, time12 } from './_kit.js';
import { vehName, bookingForm } from './_rental.js';
import { openVehicleAccounts } from './_vehicle-accounts.js';

// Vehicles: a deliberately simple fleet list. Each card shows the car, its price(s), who it is out with, and three actions:
// Accounts, Book and Edit. Everything else (status, mileage, insurance, removal...) lives inside the Edit window.
const photoBox = (url, alt = '') => `<div class="veh-photo">${url ? `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy">` : '<i class="bi bi-car-front"></i>'}</div>`;

export async function render(el, ctx) {
  const canEdit = ctx.can('vehicles.manage'); const st = { q: '', archived: 0 }; let rows = [];
  el.innerHTML = `<div class="page-head"><div><h1>Vehicles</h1><p>Your fleet, prices and who has each car.</p></div>${canEdit ? '<button class="btn btn-fb" id="add"><i class="bi bi-plus-lg me-1"></i>Add vehicle</button>' : ''}</div>
  <div class="filters"><div class="search"><i class="bi bi-search"></i><input id="q" class="form-control" placeholder="Search make, model or plate…"></div>${canEdit ? '<div class="form-check form-switch ms-2"><input class="form-check-input" type="checkbox" id="ar"><label class="form-check-label small" for="ar">Show removed</label></div>' : ''}</div><div class="row g-3" id="l">${skeleton(3, 200)}</div>`;
  const $ = s => el.querySelector(s);
  const load = async () => { try { rows = await get('/b/rentals/vehicles', st); draw(); } catch (e) { $('#l').innerHTML = `<div class="col-12">${empty('bi-exclamation-triangle', 'Could not load', e.message)}</div>`; } };
  const draw = () => {
    $('#l').innerHTML = rows.length ? rows.map(v => {
      const cb = v.current_booking;
      const out = cb ? `<div class="small mt-2"><i class="bi bi-person me-1"></i>Out with <b>${esc(cb.customer)}</b> until ${fmtDate(cb.return_date)}${cb.rate_type === 'half' ? ' ' + time12(cb.return_time) : ''}</div>` : '';
      const tag = v.archived ? pill('Removed', 'danger') : v.status === 'maintenance' ? pill('Maintenance', 'danger') : '';
      return `<div class="col-12 col-md-6 col-xl-4"><div class="fb-card veh-card h-100 p-0 overflow-hidden ${v.archived ? 'opacity-50' : ''}">${photoBox(v.image_url, vehName(v))}
      <div class="p-3 d-flex flex-column gap-1">
        <div class="d-flex justify-content-between align-items-start gap-2"><div class="min-w-0"><div class="fw-bold text-truncate">${esc(vehName(v))}</div><div class="small muted">${esc(v.plate)}${v.color ? ' · ' + esc(v.color) : ''}</div></div>${tag}</div>
        <div class="veh-price"><span class="fs-4 fw-bold" style="color:var(--primary)">${money(v.daily_rate)}</span><small class="muted"> / day</small>${Number(v.half_day_rate) > 0 ? `<span class="ms-3 fw-semibold">${money(v.half_day_rate)}</span><small class="muted"> / half day</small>` : ''}</div>
        ${out}
        <div class="d-flex gap-2 flex-wrap mt-2">${v.cycle ? `<button class="btn btn-sm btn-soft" data-ac="${v.id}" title="Income, expenses, leasing and profit"><i class="bi bi-calculator me-1"></i>Accounts</button>` : ''}${!v.archived && ctx.can('bookings.manage') && v.status !== 'maintenance' ? `<button class="btn btn-sm btn-fb" data-b="${v.id}"><i class="bi bi-calendar-plus me-1"></i>Book</button>` : ''}${canEdit && !v.archived ? `<button class="btn btn-sm btn-soft" data-e="${v.id}"><i class="bi bi-pencil me-1"></i>Edit</button>` : ''}${canEdit && v.archived ? `<button class="btn btn-sm btn-soft" data-r="${v.id}">Restore</button>` : ''}</div>
      </div></div></div>`;
    }).join('') : `<div class="col-12">${empty('bi-car-front', 'No vehicles yet', canEdit ? 'Add your first vehicle to start taking bookings.' : '')}</div>`;
    const by = a => $('#l').querySelectorAll(`[data-${a}]`);
    by('ac').forEach(b => b.onclick = () => openVehicleAccounts(ctx, Number(b.dataset.ac), load));
    by('e').forEach(b => b.onclick = () => form(rows.find(x => x.id == b.dataset.e)));
    by('b').forEach(b => b.onclick = () => bookingForm(ctx, { vehicleId: Number(b.dataset.b), onDone: load }));
    by('r').forEach(b => b.onclick = async () => { try { await post(`/b/rentals/vehicles/${b.dataset.r}/restore`, {}); ok('Vehicle restored'); load(); } catch (e) { fail(e); } });
  };
  // Removing a vehicle keeps its booking history (archived); a car that never had a booking or servicing is deleted.
  async function remove(v, modal) {
    if (!(await confirmBox({ title: `Remove ${esc(vehName(v))}?`, message: 'If it has booking history it is archived (history is kept); otherwise it is deleted.', confirmText: 'Remove', danger: true }))) return;
    try { const r = await del('/b/rentals/vehicles/' + v.id); ok(r.archived ? 'Vehicle archived' : 'Vehicle deleted'); if (modal) modal.close(); load(); } catch (e) { fail(e); }
  }
  function form(v) {
    let photo = null, removePhoto = false; const f = s => m.el.querySelector(s);
    const val = (k, d = '') => (v && v[k] !== null && v[k] !== undefined ? v[k] : d);
    const m = openModal({ size: 'modal-lg', title: v ? 'Edit vehicle' : 'Add vehicle', body: `<div class="row g-3"><div class="col-md-4"><div id="pv">${photoBox(v && v.image_url)}</div><input type="file" id="file" accept="image/*" class="form-control form-control-sm mt-2">${v && v.image_url ? '<button class="btn btn-sm btn-danger-soft mt-2" id="rp">Remove photo</button>' : ''}</div>
      <div class="col-md-8"><div class="row g-2"><div class="col-6"><label class="form-label">Make *</label><input class="form-control" id="mk" value="${esc(v ? v.make : '')}" placeholder="Perodua"></div><div class="col-6"><label class="form-label">Model *</label><input class="form-control" id="md" value="${esc(v ? v.model : '')}" placeholder="Myvi"></div><div class="col-4"><label class="form-label">Year</label><input class="form-control" id="yr" type="number" min="1980" value="${val('year')}"></div><div class="col-4"><label class="form-label">Plate *</label><input class="form-control" id="pl" value="${esc(v ? v.plate : '')}" style="text-transform:uppercase"></div><div class="col-4"><label class="form-label">Colour</label><input class="form-control" id="cl" value="${esc(val('color'))}"></div>
        <div class="col-6"><label class="form-label">Price per day *</label><input class="form-control" id="dp" type="number" min="0" step="0.01" inputmode="decimal" value="${val('daily_rate')}"></div><div class="col-6"><label class="form-label">Price per half day</label><input class="form-control" id="hp" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(val('half_day_rate', 0)) > 0 ? v.half_day_rate : ''}" placeholder="Optional"></div><div class="col-12 form-text mt-0">Fill the half-day price only if you rent this car by half day (up to 12 hours). Leave it empty and half-day bookings are not offered for this car.</div></div></div>
      <div class="col-12"><div class="fb-card py-2"><div class="fw-semibold mb-2"><i class="bi bi-bank me-1"></i>Leasing <span class="muted small">(optional)</span></div><div class="row g-2"><div class="col-6 col-md-4"><label class="form-label">Leasing fee per month</label><input class="form-control" id="lf" type="number" min="0" step="0.01" inputmode="decimal" value="${v && Number(v.lease_fee) ? v.lease_fee : ''}" placeholder="e.g. 2000"></div><div class="col-6 col-md-4"><label class="form-label">Paid on day of month</label><input class="form-control" id="ld" type="number" min="1" max="31" value="${val('lease_day')}" placeholder="e.g. 9"></div><div class="col-12 col-md-4"><label class="form-label">Leasing started <span class="muted small">(optional)</span></label><input class="form-control" id="ls" type="date" value="${val('lease_since')}"></div></div><div class="form-text">On the lease day the car closes its accounts and shows its profit after the leasing fee; a new cycle then starts from zero. Profit only counts once the car has earned enough to cover its expenses and the fee. Leave empty to use calendar months.</div></div></div>
      <div class="col-12"><details class="veh-more"><summary class="small muted">Service reminders &amp; availability <span class="small">(optional)</span></summary><div class="row g-2 mt-1"><div class="col-6 col-md-3"><label class="form-label">Mileage (km)</label><input class="form-control" id="ml" type="number" min="0" value="${val('mileage')}"></div><div class="col-6 col-md-3"><label class="form-label">Insurance expires</label><input class="form-control" id="ie" type="date" value="${val('insurance_expiry')}"></div><div class="col-6 col-md-3"><label class="form-label">Road tax expires</label><input class="form-control" id="re" type="date" value="${val('road_tax_expiry')}"></div><div class="col-6 col-md-3"><label class="form-label">Availability</label><select class="form-select" id="st" ${v && v.status === 'rented' ? 'disabled' : ''}><option value="available" ${(v ? v.status : 'available') === 'available' ? 'selected' : ''}>Available</option><option value="maintenance" ${v && v.status === 'maintenance' ? 'selected' : ''}>Under maintenance (cannot be booked)</option>${v && v.status === 'rented' ? '<option value="rented" selected>Out on rental</option>' : ''}</select></div></div></details></div></div>`,
      footer: `${v ? '<button class="btn btn-danger-soft me-auto" id="rm"><i class="bi bi-trash me-1"></i>Remove vehicle</button>' : ''}<button class="btn btn-soft" data-bs-dismiss="modal">Cancel</button><button class="btn btn-fb" id="go">Save vehicle</button>` });
    f('#file').onchange = async e => { const file = e.target.files[0]; if (!file) return; try { photo = await resizeImage(file, 1100, 0.84); f('#pv').innerHTML = photoBox(photo); removePhoto = false; } catch (er) { fail(er); } };
    if (v && v.image_url) f('#rp').onclick = () => { removePhoto = true; photo = null; f('#pv').innerHTML = photoBox(null); };
    if (v) f('#rm').onclick = () => remove(v, m);
    f('#go').onclick = e => busy(e.currentTarget, 'Saving…', async () => {
      try {
        // Only the fields on this form are sent: anything not shown here (gearbox, seats, notes...) is left exactly as saved.
        const body = { make: f('#mk').value, model: f('#md').value, year: f('#yr').value, plate: f('#pl').value, daily_rate: f('#dp').value, half_day_rate: f('#hp').value, color: f('#cl').value, mileage: f('#ml').value, insurance_expiry: f('#ie').value, road_tax_expiry: f('#re').value, lease_fee: f('#lf').value, lease_day: f('#ld').value, lease_since: f('#ls').value, status: f('#st').disabled ? undefined : f('#st').value };
        let id = v && v.id; if (v) await put('/b/rentals/vehicles/' + v.id, body); else id = (await post('/b/rentals/vehicles', body)).id;
        if (photo) { try { await post(`/b/rentals/vehicles/${id}/image`, { data: photo }); } catch (er) { fail(er); } } else if (removePhoto && v) await del(`/b/rentals/vehicles/${id}/image`);
        ok('Vehicle saved'); m.close(); load();
      } catch (er) { fail(er); }
    });
  }
  $('#q').oninput = debounce(e => { st.q = e.target.value; load(); }, 300);
  if (canEdit) { $('#add').onclick = () => form(null); $('#ar').onchange = e => { st.archived = e.target.checked ? 1 : 0; load(); }; }
  ['vehicle.changed', 'booking.changed'].forEach(e => ctx.on(e, debounce(load, 500))); await load();
}
