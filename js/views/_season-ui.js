// Shared pieces of the seasonal-theme screens (Developer console + business "Website theme" page).
import { esc } from '../ui.js';

export const SEASONS = [
  { key: 'normal', icon: 'bi-brightness-high-fill', name: 'Normal', desc: 'The usual look. Nothing seasonal, everything exactly as it always is.', chips: ['Standard colours'] },
  { key: 'winter', icon: 'bi-snow2', name: 'Winter', desc: 'Cool icy colours, gently falling snow, frosted corners, icicles on the top bar and a little snow on the logo.', chips: ['Snowfall', 'Icicles', 'Frost', 'Snow-capped logo'] },
  { key: 'christmas', icon: 'bi-tree-fill', name: 'Christmas & New Year', desc: 'Festive red, green and gold: twinkling lights and baubles, a Santa hat on the logo, Santa’s sleigh crossing the sky, a live countdown, and fireworks for the New Year.', chips: ['Lights & baubles', 'Santa hat', 'Sleigh', 'Countdown', 'Fireworks'] }
];
export const NAME = Object.fromEntries(SEASONS.map(s => [s.key, s.name]));

/** Draws the option cards into `host`. value = selected key. `inherit` adds a "follow the platform" card. */
export function optionCards(host, { value, onPick, inherit = null, disabled = false }) {
  const all = inherit ? [{ key: 'inherit', icon: 'bi-link-45deg', name: 'Follow the platform', desc: `Use whatever the platform Developer has chosen for websites (right now: ${NAME[inherit.current] || 'Normal'}).`, chips: ['Automatic'] }, ...SEASONS] : SEASONS;
  const paint = v => {
    host.innerHTML = all.map(s => `<button type="button" class="ss-opt ${s.key} ${v === s.key ? 'on' : ''}" data-k="${s.key}" ${disabled ? 'disabled' : ''} aria-pressed="${v === s.key}">
      <span class="ss-scene" aria-hidden="true">${s.key === 'christmas' ? '<span class="ss-lights"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>' : ''}${s.key === 'winter' ? '<span class="ss-ice"></span>' : ''}<i class="bi ${s.icon} ss-ico"></i></span>
      <span class="ss-body"><b>${esc(s.name)}</b><span>${esc(s.desc)}</span><span class="ss-chips">${s.chips.map(c => `<em>${esc(c)}</em>`).join('')}</span></span>
      <span class="ss-tick"><i class="bi bi-check-lg"></i></span></button>`).join('');
    host.querySelectorAll('.ss-opt').forEach(b => b.onclick = () => { if (disabled) return; value = b.dataset.k; paint(value); onPick && onPick(value); });
  };
  paint(value); return { set: paint, get: () => value };
}
