// Website theme: the Super Admin (or a shopkeeper with the "theme.manage" permission) switches the business website
// between Normal, Winter and Christmas & New Year, and can go back to Normal at any time.
import { get, put } from '../api.js';
import { esc, ok, fail, pill } from '../ui.js';
import { optionCards, NAME } from './_season-ui.js';

export async function render(el, ctx) {
  let d = await get('/b/season'); let pick = d.site_season;
  const locked = !d.can_change;
  const status = () => `<div class="ss-status"><i class="bi ${d.effective === 'normal' ? 'bi-brightness-high-fill' : d.effective === 'winter' ? 'bi-snow2' : 'bi-tree-fill'}"></i><div><div class="fw-semibold">Your website is showing: ${esc(NAME[d.effective])} ${d.site_season === 'inherit' ? pill('Following the platform', 'info') : pill('Chosen by your business', 'gold')}</div><div class="small muted">Visitors see the change within about a minute, with no reload and nothing to upload.</div></div></div>`;
  el.innerHTML = `<div class="page-head"><div><h1>Website theme</h1><p>Make your website feel festive for the season. You can return to Normal whenever you like.</p></div><button class="btn btn-fb" id="sv" ${locked ? 'disabled' : ''}>Save theme</button></div>
    <div id="st">${status()}</div>
    ${!d.has_website ? '<div class="alert alert-warning small">This business has no public website switched on yet, so there is nothing to decorate.</div>' : ''}
    ${locked ? `<div class="alert alert-info small"><i class="bi bi-lock me-1"></i>${d.platform.admins_can_change ? 'You need the “Switch the website theme” permission to change this.' : 'The platform Developer is controlling website themes right now.'}</div>` : ''}
    <div id="opts" class="ss-grid"></div>
    <p class="small muted mt-3">The seasonal look changes only colours and decorations. Products, prices, orders and everything else work exactly the same. Visitors can switch the effects off with the small button at the bottom-left of the site.</p>`;
  const cards = optionCards(el.querySelector('#opts'), { value: pick, inherit: { current: d.platform.sites }, disabled: locked, onPick: v => { pick = v; } });
  el.querySelector('#sv').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.classList.add('is-loading');
    try { d = await put('/b/season', { site_season: pick }); pick = d.site_season; cards.set(pick); el.querySelector('#st').innerHTML = status(); ok('Website theme saved', `Your website is now showing: ${NAME[d.effective]}.`); }
    catch (err) { fail(err); } finally { b.disabled = false; b.classList.remove('is-loading'); }
  };
}
