// Developer console → Seasonal themes: one place to control the FBBMS look (all interfaces) and every business website.
import { get, put } from '../api.js';
import { esc, ok, fail, pill, confirmBox, fmtDateTime } from '../ui.js';
import { optionCards, NAME } from './_season-ui.js';

export async function render(el, ctx) {
  let d = await get('/developer/season'); let app = d.season.app, sites = d.season.sites;
  const FS = window.FBSeason; const savedApp = () => d.season.app;
  if (ctx) ctx.cleanup = () => { if (FS && FS.get() !== savedApp()) FS.set(savedApp()); }; // leaving the page without saving drops the preview

  const frame = () => `<div class="page-head"><div><h1>Seasonal themes</h1><p>Winter and Christmas &amp; New Year looks for FBBMS and for the business websites. Normal is always one click away.</p></div>
      <button class="btn btn-soft" id="allNormal"><i class="bi bi-arrow-counterclockwise me-1"></i>Return everything to Normal</button></div>
    <div class="fb-card mb-4"><div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3"><div><h5 class="mb-1"><i class="bi bi-window-stack me-2"></i>FBBMS interface</h5><div class="small muted">Applies to the sign-in page, this Developer console and every business owner’s and shopkeeper’s screens, instantly and live. No feature or logic changes: only colours and decorations. Each person can still switch the effects off with the button at the top.</div></div><button class="btn btn-fb" id="svApp">Save FBBMS theme</button></div>
      <div id="appOpts" class="ss-grid"></div><div class="small muted mt-2" id="appInfo"></div></div>
    <div class="fb-card mb-4"><div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3"><div><h5 class="mb-1"><i class="bi bi-globe2 me-2"></i>Business websites</h5><div class="small muted">The default look of every business website (zanlux.online and others). Websites follow it within about a minute, with no reload and no redeploy.</div></div><button class="btn btn-fb" id="svSites">Save website default</button></div>
      <div id="siteOpts" class="ss-grid"></div>
      <div class="d-flex flex-wrap align-items-center gap-3 mt-3"><div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" id="chg" ${d.season.admins_can_change ? 'checked' : ''}><label class="form-check-label" for="chg">Let business admins change their own website theme</label></div>
      <button class="btn btn-soft btn-sm" id="applyAll"><i class="bi bi-broadcast me-1"></i>Apply the default to all businesses now</button></div>
      <div class="small muted mt-2">“Apply to all” removes each business’s own choice, so every website follows the default above.</div></div>
    <div class="fb-card"><h5 class="mb-3"><i class="bi bi-shop-window me-2"></i>Each business website</h5><div class="tbl-wrap"><table class="fb-table stack"><thead><tr><th>Business</th><th>Website</th><th>Its own choice</th><th>Showing now</th></tr></thead><tbody id="rows"></tbody></table></div></div>`;

  function rows() {
    el.querySelector('#rows').innerHTML = d.businesses.map(b => `<tr><td data-label="Business"><b>${esc(b.name)}</b> <span class="muted small">${esc(b.slug)}</span></td><td data-label="Website">${b.has_website ? pill('On', 'success') : pill('No website', '')}</td>
      <td data-label="Its own choice"><select class="form-select form-select-sm" data-b="${b.id}" style="max-width:230px"><option value="inherit" ${b.choice === 'inherit' ? 'selected' : ''}>Follow the default</option>${['normal', 'winter', 'christmas'].map(k => `<option value="${k}" ${b.choice === k ? 'selected' : ''}>${NAME[k]}</option>`).join('')}</select></td>
      <td data-label="Showing now">${pill(NAME[b.effective], b.effective === 'normal' ? '' : b.effective === 'winter' ? 'info' : 'danger')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No businesses yet</td></tr>';
    el.querySelectorAll('[data-b]').forEach(s => s.onchange = async () => { try { d = await put(`/developer/businesses/${s.dataset.b}/season`, { site_season: s.value }); rows(); ok('Website theme updated'); } catch (e) { fail(e); } });
  }
  const info = () => { el.querySelector('#appInfo').textContent = d.season.updated_at ? `Last changed ${fmtDateTime(d.season.updated_at)}${d.season.updated_by ? ' by ' + d.season.updated_by : ''}. Currently saved: ${NAME[d.season.app]}.` : `Currently saved: ${NAME[d.season.app]}.`; };
  el.innerHTML = frame(); rows(); info();

  const appCards = optionCards(el.querySelector('#appOpts'), { value: app, onPick: v => { app = v; if (FS) FS.set(v); } }); // live preview on this screen only until saved
  const siteCards = optionCards(el.querySelector('#siteOpts'), { value: sites, onPick: v => { sites = v; } });
  const busy = (b, on) => { b.disabled = on; b.classList.toggle('is-loading', on); };
  const save = async (btn, body, msg) => { busy(btn, true); try { d = await put('/developer/season', body); app = d.season.app; sites = d.season.sites; appCards.set(app); siteCards.set(sites); rows(); info(); if (ctx) ctx.platformTheme = { ...(ctx.platformTheme || {}), season: d.season.app }; if (FS) FS.set(d.season.app); ok(msg); return true; } catch (e) { fail(e); return false; } finally { busy(btn, false); } };

  el.querySelector('#svApp').onclick = e => save(e.currentTarget, { app }, `FBBMS now shows: ${NAME[app]}. Everyone sees it live.`);
  el.querySelector('#svSites').onclick = e => save(e.currentTarget, { sites, admins_can_change: el.querySelector('#chg').checked }, `Website default saved: ${NAME[sites]}.`);
  el.querySelector('#applyAll').onclick = async e => { const b = e.currentTarget; if (!(await confirmBox({ title: 'Apply to all businesses?', message: `Every business website will show “${NAME[sites]}”, replacing any choice a business made for itself.`, confirmText: 'Apply to all' }))) return; save(b, { sites, admins_can_change: el.querySelector('#chg').checked, apply_all: true }, `All websites now show: ${NAME[sites]}.`); };
  el.querySelector('#allNormal').onclick = async e => { const b = e.currentTarget; if (!(await confirmBox({ title: 'Return everything to Normal?', message: 'FBBMS and every business website go back to the normal look. You can switch a season on again at any time.', confirmText: 'Go back to Normal' }))) return; save(b, { app: 'normal', sites: 'normal', apply_all: true }, 'Everything is back to the Normal look.'); };
}
