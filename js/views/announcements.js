// Super Admin / authorised admins: post announcements, offers and new-stock notices that pop up on the business website.
import { get, post, put, del } from '../api.js';
import { esc, num, openModal, fail, ok, pill, empty, skeleton, confirmBox, resizeImage, getTz } from '../ui.js';

const KINDS = [['announcement', 'Announcement', 'bi-megaphone'], ['offer', 'Special offer', 'bi-tag'], ['new_stock', 'New stock', 'bi-stars'], ['info', 'Information', 'bi-info-circle'], ['event', 'Event', 'bi-calendar-event'], ['notice', 'Important notice', 'bi-bell']];
const KIND = Object.fromEntries(KINDS.map(k => [k[0], k]));
const STATE = { live: ['Live', 'success'], scheduled: ['Scheduled', 'info'], paused: ['Paused', 'warning'], expired: ['Ended', ''] };
const DISPLAYS = [['popup', 'Pop-up', 'bi-window-stack', 'Appears in the middle of the screen'], ['banner', 'Top banner', 'bi-layout-text-window-reverse', 'A slim bar at the top of the page'], ['corner', 'Corner card', 'bi-chat-square-text', 'A small card in the bottom corner']];
const LAYOUTS = [['center', 'Centred'], ['image_top', 'Image on top'], ['split', 'Image beside text']];
const CTAS = [['none', 'No button'], ['shop', 'Go to the shop'], ['whatsapp', 'Chat on WhatsApp'], ['call', 'Call the shop'], ['link', 'Open a link']];
const FREQ = [['once', 'Once per visitor'], ['session', 'Once per visit'], ['daily', 'Once a day'], ['always', 'Every time the page opens']];

/* Ready-made starting points. Texts are in English and Kiswahili; {shop} is replaced with the business name. */
const TEMPLATES = [
  { id: 'flash', icon: 'bi-lightning-charge-fill', name: 'Flash offer', kind: 'offer', display_style: 'popup', layout: 'center', badge: '-20%', badge_sw: '-20%', show_countdown: true, cta_type: 'shop', days: 3, frequency: 'session',
    title: 'Flash offer: 20% off this weekend', title_sw: 'Ofa ya haraka: punguzo la 20% wikendi hii',
    body: 'Enjoy 20% off selected items at {shop} for a limited time. Order online and we will confirm quickly.', body_sw: 'Pata punguzo la 20% kwa bidhaa teule za {shop} kwa muda mfupi. Agiza mtandaoni nasi tutakuthibitishia haraka.', cta_label: 'Shop the offer', cta_label_sw: 'Nunua ofa' },
  { id: 'stock', icon: 'bi-stars', name: 'New stock arrived', kind: 'new_stock', display_style: 'popup', layout: 'image_top', badge: 'NEW', badge_sw: 'MPYA', cta_type: 'shop', frequency: 'once',
    title: 'Fresh stock has just arrived', title_sw: 'Bidhaa mpya zimewasili',
    body: 'New items are now available at {shop}. Be the first to get yours before they sell out.', body_sw: 'Bidhaa mpya zinapatikana sasa {shop}. Kuwa wa kwanza kuzipata kabla hazijaisha.', cta_label: 'See what is new', cta_label_sw: 'Tazama bidhaa mpya' },
  { id: 'news', icon: 'bi-megaphone-fill', name: 'General announcement', kind: 'announcement', display_style: 'popup', layout: 'center', cta_type: 'none', frequency: 'once',
    title: 'An important update from {shop}', title_sw: 'Taarifa muhimu kutoka {shop}',
    body: 'Write your message here. Keep it short and clear so customers can read it in a few seconds.', body_sw: 'Andika ujumbe wako hapa. Uwe mfupi na wazi ili wateja waweze kuusoma ndani ya sekunde chache.' },
  { id: 'delivery', icon: 'bi-truck', name: 'Free delivery', kind: 'offer', display_style: 'banner', layout: 'center', badge: 'FREE', badge_sw: 'BURE', cta_type: 'whatsapp', days: 7, frequency: 'session',
    title: 'Free delivery on every order this week', title_sw: 'Usafirishaji bure kwa kila oda wiki hii',
    body: 'Order online and get it delivered at no extra cost.', body_sw: 'Agiza mtandaoni upelekewe bila gharama ya ziada.', cta_label: 'Order on WhatsApp', cta_label_sw: 'Agiza kwa WhatsApp' },
  { id: 'hours', icon: 'bi-clock-history', name: 'Holiday or closing hours', kind: 'notice', display_style: 'popup', layout: 'center', cta_type: 'none', frequency: 'daily',
    title: 'Our opening hours are changing', title_sw: 'Saa zetu za kufungua zinabadilika',
    body: 'Please note our new opening hours during this period. Online orders are still welcome and will be handled as soon as we reopen.', body_sw: 'Tafadhali zingatia saa zetu mpya za kufungua kwa kipindi hiki. Oda za mtandaoni bado zinapokelewa na zitashughulikiwa mara tutakapofungua.' },
  { id: 'update', icon: 'bi-info-circle-fill', name: 'Shop update', kind: 'info', display_style: 'corner', layout: 'center', cta_type: 'link', frequency: 'once',
    title: 'Good to know', title_sw: 'Taarifa kwa wateja',
    body: 'Share a small update with your visitors, like a new payment option or a delivery area.', body_sw: 'Wajulishe wageni wako taarifa ndogo, kama njia mpya ya malipo au eneo jipya la kusafirisha.', cta_label: 'Learn more', cta_label_sw: 'Soma zaidi' }
];

/** 'YYYY-MM-DDTHH:mm' in the business time zone, optionally shifted. */
function nowLocal(addMs = 0) {
  const d = new Date(Date.now() + addMs);
  try { return new Intl.DateTimeFormat('sv-SE', { timeZone: getTz(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d).replace(' ', 'T'); }
  catch { return d.toISOString().slice(0, 16); }
}
const endOfDayLocal = (days = 0) => nowLocal(days * 86400000).slice(0, 10) + 'T23:59';

let widgetP;
const loadWidget = () => widgetP || (widgetP = new Promise((res, rej) => {
  if (window.FBBMSAnnounce) return res(window.FBBMSAnnounce);
  const s = document.createElement('script'); s.src = 'embed/fbbms-announce.js'; s.onload = () => res(window.FBBMSAnnounce); s.onerror = () => { widgetP = null; rej(new Error('Could not load the preview')); }; document.head.appendChild(s);
}));

const bizForWidget = ctx => ({ name: ctx.biz.name, short_name: ctx.biz.short_name, primary: ctx.biz.theme.primary, accent: ctx.biz.theme.accent, whatsapp: ctx.biz.settings.whatsapp, phone: ctx.biz.settings.phone, timezone: getTz() });

/** Form values -> the shape the website widget receives from the public API. */
function toPublic(v) {
  return { id: 0, rev: 1, kind: v.kind, layout: v.layout, display: v.display_style, title: v.title || 'Your title appears here', title_sw: v.title_sw || null, body: v.body || null, body_sw: v.body_sw || null,
    badge: v.badge || null, badge_sw: v.badge_sw || null, code: (v.promo_code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '') || null, image_url: v.image_url || null,
    cta: { type: v.cta_type, label: v.cta_label || null, label_sw: v.cta_label_sw || null, url: v.cta_type === 'link' ? v.cta_url : v.cta_type === 'shop' ? '#shop' : null, message: v.cta_message || null },
    countdown: !!v.show_countdown && !!v.ends_local, ends_at: v.ends_local ? new Date(Date.now() + 2 * 86400000 + 5 * 3600000 + 14 * 60000).toISOString() : null, frequency: v.frequency, delay: 0, lang: v.default_lang };
}

export async function render(el, ctx) {
  let rows = [], meta = { max: 60, uploads: true }, filter = 'all';
  const web = !!ctx.biz.settings.has_website;
  el.innerHTML = `<div class="page-head"><div><h1>Announcements & offers</h1><p>Post offers, news and new-stock notices that pop up on your website in your brand colours.</p></div><button class="btn btn-fb" id="newBtn"><i class="bi bi-plus-lg me-1"></i>New announcement</button></div>
    ${web ? '' : '<div class="alert alert-warning small"><i class="bi bi-exclamation-triangle me-1"></i>This business does not have a website connected yet. You can prepare announcements now; they appear as soon as a website is connected.</div>'}
    <div id="kpis" class="row g-3 mb-3"></div><div class="chips mb-3" id="filters"></div><div id="list">${skeleton(3, 120)}</div>`;
  const $ = s => el.querySelector(s);

  async function load() {
    try { const r = await get('/b/announcements'); rows = r.rows; meta = r; draw(); } catch (e) { $('#list').innerHTML = `<div class="fb-card">${empty('bi-exclamation-triangle', 'Could not load announcements', e.message)}</div>`; }
  }

  function draw() {
    const c = k => rows.filter(r => r.state === k).length;
    const kp = (ico, lbl, val) => `<div class="col-6 col-xl-3"><div class="kpi"><div class="ico"><i class="bi ${ico}"></i></div><div class="lbl">${lbl}</div><div class="val">${val}</div></div></div>`;
    $('#kpis').innerHTML = kp('bi-broadcast', 'Live now', num(c('live'))) + kp('bi-calendar-check', 'Scheduled', num(c('scheduled'))) + kp('bi-eye', 'Times shown', num(rows.reduce((a, r) => a + r.views, 0))) + kp('bi-hand-index-thumb', 'Button clicks', num(rows.reduce((a, r) => a + r.clicks, 0)));
    const F = [['all', 'All'], ['live', 'Live'], ['scheduled', 'Scheduled'], ['paused', 'Paused'], ['expired', 'Ended']];
    $('#filters').innerHTML = F.map(([k, l]) => `<button class="chip ${filter === k ? 'active' : ''}" data-f="${k}">${l}<span class="ms-1 muted">${k !== 'all' ? c(k) : rows.length}</span></button>`).join('');
    $('#filters').querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    const list = rows.filter(r => filter === 'all' || r.state === filter);
    if (!rows.length) { $('#list').innerHTML = `<div class="fb-card">${empty('bi-megaphone', 'No announcements yet', 'Create your first one: pick a template, edit the words and publish.')}<div class="text-center pb-3"><button class="btn btn-fb" id="firstBtn"><i class="bi bi-plus-lg me-1"></i>Create announcement</button></div></div>`; $('#firstBtn').onclick = () => form(); return; }
    if (!list.length) { $('#list').innerHTML = `<div class="fb-card">${empty('bi-funnel', 'Nothing here', 'No announcements match this filter.')}</div>`; return; }
    $('#list').innerHTML = `<div class="row g-3">${list.map(card).join('')}</div>`;
    $('#list').querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(b.dataset.a, rows.find(r => r.id == b.dataset.id), b));
  }

  const when = r => r.state === 'scheduled' ? `Starts ${r.starts_local.replace('T', ' ')}` : r.ends_local ? `Ends ${r.ends_local.replace('T', ' ')}` : 'No end date';
  function card(r) {
    const [sl, sk] = STATE[r.state] || ['', '']; const k = KIND[r.kind] || KINDS[0]; const d = DISPLAYS.find(x => x[0] === r.display_style) || DISPLAYS[0];
    return `<div class="col-lg-6 col-xxl-4"><div class="fb-card h-100 d-flex flex-column">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-2"><span class="pill gold"><i class="bi ${k[2]} me-1"></i>${k[1]}</span>${pill(sl, sk)}</div>
      <div class="d-flex gap-3">${r.image_url ? `<img src="${esc(r.image_url)}" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:12px;flex:none">` : ''}<div style="min-width:0"><h3 class="mb-1" style="font-size:1.05rem;word-break:break-word">${esc(r.title)}</h3><div class="small muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(r.body || '')}</div></div></div>
      <div class="d-flex flex-wrap gap-2 mt-3 small muted"><span><i class="bi ${d[2]} me-1"></i>${d[1]}</span><span><i class="bi bi-clock me-1"></i>${esc(when(r))}</span>${r.title_sw ? '<span><i class="bi bi-translate me-1"></i>Kiswahili</span>' : ''}${r.promo_code ? `<span><i class="bi bi-ticket-perforated me-1"></i>${esc(r.promo_code)}</span>` : ''}</div>
      <div class="d-flex gap-3 mt-2 small"><span title="Times shown"><i class="bi bi-eye me-1"></i>${num(r.views)}</span><span title="Button clicks"><i class="bi bi-hand-index-thumb me-1"></i>${num(r.clicks)}</span><span title="Click rate">${r.ctr}%</span></div>
      <div class="d-flex flex-wrap gap-2 mt-auto pt-3">
        <button class="btn btn-sm btn-soft" data-a="preview" data-id="${r.id}"><i class="bi bi-eye me-1"></i>Preview</button>
        <button class="btn btn-sm btn-soft" data-a="edit" data-id="${r.id}"><i class="bi bi-pencil me-1"></i>Edit</button>
        <button class="btn btn-sm btn-soft" data-a="toggle" data-id="${r.id}">${r.status === 'paused' ? '<i class="bi bi-play-fill me-1"></i>Publish' : '<i class="bi bi-pause-fill me-1"></i>Pause'}</button>
        <button class="btn btn-sm btn-soft" data-a="copy" data-id="${r.id}" title="Duplicate"><i class="bi bi-copy"></i></button>
        <button class="btn btn-sm btn-danger-soft" data-a="del" data-id="${r.id}" title="Delete"><i class="bi bi-trash"></i></button></div></div></div>`;
  }

  async function act(a, r, btn) {
    try {
      if (a === 'preview') return previewModal(toForm(r));
      if (a === 'edit') return form(r);
      if (a === 'toggle') { await post(`/b/announcements/${r.id}/status`, { status: r.status === 'paused' ? 'active' : 'paused' }); ok(r.status === 'paused' ? 'Announcement published' : 'Announcement paused'); return load(); }
      if (a === 'copy') { btn.disabled = true; await post(`/b/announcements/${r.id}/duplicate`); ok('Copy created', 'The copy is paused. Edit it, then publish.'); return load(); }
      if (a === 'del') { if (!(await confirmBox({ title: 'Delete this announcement?', message: 'It disappears from your website straight away. This cannot be undone.', confirmText: 'Delete', danger: true }))) return; await del('/b/announcements/' + r.id); ok('Announcement deleted'); load(); }
    } catch (e) { fail(e); if (btn) btn.disabled = false; }
  }

  const toForm = r => ({ ...r, ends_local: r.ends_local, starts_local: r.starts_local });

  /* ---------- preview-only modal (from the list) ---------- */
  async function previewModal(v) {
    const m = openModal({ title: 'Preview', size: 'modal-xl', body: previewShell() });
    await mountPreview(m.el, () => v, true);
  }
  const previewShell = () => `<div class="d-flex flex-wrap gap-2 align-items-center mb-2"><div class="btn-group btn-group-sm"><button class="btn btn-soft active" data-dev="desktop"><i class="bi bi-display me-1"></i>Computer</button><button class="btn btn-soft" data-dev="phone"><i class="bi bi-phone me-1"></i>Phone</button></div><div class="btn-group btn-group-sm"><button class="btn btn-soft active" data-site="dark"><i class="bi bi-moon-stars me-1"></i>Dark website</button><button class="btn btn-soft" data-site="light"><i class="bi bi-sun me-1"></i>Light website</button></div></div>
    <div class="pv-wrap" style="display:flex;justify-content:center"><div class="pv-frame" style="position:relative;width:100%;height:520px;border-radius:16px;overflow:hidden;border:1px solid var(--border);background:#0b0a08;transition:width .25s"><div class="pv-site" style="position:absolute;inset:0;padding:22px"><div style="height:14px;width:34%;border-radius:8px;background:rgba(128,128,128,.35)"></div><div style="height:34px;width:70%;border-radius:8px;background:rgba(128,128,128,.25);margin-top:26px"></div><div style="height:12px;width:55%;border-radius:8px;background:rgba(128,128,128,.2);margin-top:14px"></div><div style="display:flex;gap:12px;margin-top:30px"><div style="flex:1;height:120px;border-radius:14px;background:rgba(128,128,128,.18)"></div><div style="flex:1;height:120px;border-radius:14px;background:rgba(128,128,128,.18)"></div></div></div><div class="pv-mount" style="position:absolute;inset:0"></div></div></div>
    <div class="small muted mt-2">This is how it looks on your website. Colours come from your brand colours. Visitors can switch between English and Kiswahili with the EN | SW button.</div>`;

  async function mountPreview(root, getV, fullscreenOnly) {
    let dev = 'desktop', site = 'dark', h = null;
    const frame = root.querySelector('.pv-frame'), mount = root.querySelector('.pv-mount'), siteEl = root.querySelector('.pv-site');
    const draw = async () => {
      try { const W = await loadWidget(); const v = getV(); frame.style.width = dev === 'phone' ? '380px' : '100%'; frame.style.background = site === 'dark' ? '#0b0a08' : '#faf7f0'; siteEl.style.color = site === 'dark' ? '#fff' : '#000';
        if (h) h.destroy(); h = W.preview(toPublic(v), { mount, business: bizForWidget(ctx), theme: site, mode: v.display_style, headingFont: '"Playfair Display",Georgia,serif', bodyFont: 'Inter,system-ui,sans-serif' }); } catch (e) { mount.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
    };
    root.querySelectorAll('[data-dev]').forEach(b => b.onclick = () => { dev = b.dataset.dev; root.querySelectorAll('[data-dev]').forEach(x => x.classList.toggle('active', x === b)); draw(); });
    root.querySelectorAll('[data-site]').forEach(b => b.onclick = () => { site = b.dataset.site; root.querySelectorAll('[data-site]').forEach(x => x.classList.toggle('active', x === b)); draw(); });
    await draw(); return draw;
  }

  /* ---------- create / edit ---------- */
  function form(r) {
    const e = !!r; const base = r ? toForm(r) : { kind: 'announcement', layout: 'center', display_style: 'popup', title: '', title_sw: '', body: '', body_sw: '', badge: '', badge_sw: '', promo_code: '', image_url: '', cta_type: 'none', cta_label: '', cta_label_sw: '', cta_url: '', cta_message: '', show_countdown: false, frequency: 'once', delay_seconds: 2, default_lang: 'auto', priority: 0, starts_local: '', ends_local: '' };
    const sel = (id, opts, val) => `<select class="form-select" id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(val) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const m = openModal({ title: e ? 'Edit announcement' : 'New announcement', size: 'modal-xl', body: `<div class="row g-4"><div class="col-lg-7">
      ${e ? '' : `<div class="mb-3"><label class="form-label">Start from a template</label><div class="d-flex flex-wrap gap-2" id="tpls">${TEMPLATES.map(t => `<button type="button" class="chip" data-t="${t.id}"><i class="bi ${t.icon} me-1"></i>${t.name}</button>`).join('')}</div></div>`}
      <div class="btn-group btn-group-sm mb-2" role="group"><button type="button" class="btn btn-soft active" data-lt="en">English</button><button type="button" class="btn btn-soft" data-lt="sw">Kiswahili</button></div>
      <div data-lp="en"><div class="mb-3"><label class="form-label" for="f_title">Title *</label><input class="form-control" id="f_title" maxlength="140" value="${esc(base.title)}" placeholder="e.g. 25% off your first order"></div>
        <div class="mb-3"><label class="form-label" for="f_body">Message</label><textarea class="form-control" id="f_body" rows="4" maxlength="1200" placeholder="Details customers should know">${esc(base.body)}</textarea><div class="form-text">Use **double stars** to make words bold. A blank line starts a new paragraph.</div></div>
        <div class="row g-3"><div class="col-sm-5"><label class="form-label" for="f_badge">Badge (optional)</label><input class="form-control" id="f_badge" maxlength="24" value="${esc(base.badge)}" placeholder="-25%"></div><div class="col-sm-7"><label class="form-label" for="f_cta_label">Button text</label><input class="form-control" id="f_cta_label" maxlength="40" value="${esc(base.cta_label)}" placeholder="Shop now"></div></div></div>
      <div data-lp="sw" class="d-none"><div class="mb-3"><label class="form-label" for="f_title_sw">Title in Kiswahili</label><input class="form-control" id="f_title_sw" maxlength="140" value="${esc(base.title_sw)}" placeholder="mfano: Punguzo la 25% kwa oda yako ya kwanza"></div>
        <div class="mb-3"><label class="form-label" for="f_body_sw">Message in Kiswahili</label><textarea class="form-control" id="f_body_sw" rows="4" maxlength="1200">${esc(base.body_sw)}</textarea></div>
        <div class="row g-3"><div class="col-sm-5"><label class="form-label" for="f_badge_sw">Badge in Kiswahili</label><input class="form-control" id="f_badge_sw" maxlength="24" value="${esc(base.badge_sw)}"></div><div class="col-sm-7"><label class="form-label" for="f_cta_label_sw">Button text in Kiswahili</label><input class="form-control" id="f_cta_label_sw" maxlength="40" value="${esc(base.cta_label_sw)}" placeholder="Nunua sasa"></div></div>
        <div class="form-text mt-2">Kiswahili is optional. If you fill it in, visitors can switch between English and Kiswahili.</div></div>
      <hr><div class="row g-3">
        <div class="col-sm-6"><label class="form-label" for="f_kind">Type</label>${sel('f_kind', KINDS.map(k => [k[0], k[1]]), base.kind)}</div>
        <div class="col-sm-6"><label class="form-label" for="f_promo">Promo code (optional)</label><input class="form-control" id="f_promo" maxlength="40" value="${esc(base.promo_code)}" placeholder="ZAN25" style="text-transform:uppercase"></div>
        <div class="col-12"><label class="form-label">How it appears</label><div class="row g-2">${DISPLAYS.map(d => `<div class="col-sm-4"><label class="fb-card p-2 d-block h-100" style="cursor:pointer"><input type="radio" class="form-check-input me-2" name="f_display" value="${d[0]}" ${base.display_style === d[0] ? 'checked' : ''}><b><i class="bi ${d[2]} me-1"></i>${d[1]}</b><div class="small muted">${d[3]}</div></label></div>`).join('')}</div></div>
        <div class="col-sm-6" id="layoutBox"><label class="form-label" for="f_layout">Pop-up layout</label>${sel('f_layout', LAYOUTS, base.layout)}</div>
        <div class="col-12"><label class="form-label">Picture (optional)</label><div class="d-flex align-items-center gap-3 flex-wrap"><div id="imgBox" style="width:72px;height:72px;border-radius:14px;overflow:hidden;background:var(--surface2);display:grid;place-items:center" class="muted">${base.image_url ? `<img src="${esc(base.image_url)}" alt="" style="width:100%;height:100%;object-fit:cover">` : '<i class="bi bi-image fs-4"></i>'}</div>
          <div><input type="file" id="f_file" accept="image/*" class="d-none"><button type="button" class="btn btn-soft btn-sm" id="pickImg" ${meta.uploads === false ? 'disabled' : ''}><i class="bi bi-upload me-1"></i>Upload picture</button> <button type="button" class="btn btn-soft btn-sm ${base.image_url ? '' : 'd-none'}" id="rmImg">Remove</button>${meta.uploads === false ? '<div class="small text-warning mt-1">Picture upload is not set up on the server yet.</div>' : ''}</div></div></div>
        <div class="col-sm-6"><label class="form-label" for="f_cta">Button</label>${sel('f_cta', CTAS, base.cta_type)}</div>
        <div class="col-sm-6 d-none" id="urlBox"><label class="form-label" for="f_url">Link address</label><input class="form-control" id="f_url" maxlength="400" value="${esc(base.cta_url)}" placeholder="https://…"></div>
        <div class="col-12 d-none" id="msgBox"><label class="form-label" for="f_msg">WhatsApp message (optional)</label><input class="form-control" id="f_msg" maxlength="300" value="${esc(base.cta_message)}" placeholder="Leave empty to write one automatically"></div></div>
      <hr><div class="row g-3"><div class="col-sm-6"><label class="form-label" for="f_start">Starts (optional)</label><input type="datetime-local" class="form-control" id="f_start" value="${esc(base.starts_local)}"></div><div class="col-sm-6"><label class="form-label" for="f_end">Ends (optional)</label><input type="datetime-local" class="form-control" id="f_end" value="${esc(base.ends_local)}"></div>
        <div class="col-12 d-flex flex-wrap gap-2 align-items-center"><span class="small muted">Quick end:</span><button type="button" class="chip" data-end="0">Tonight</button><button type="button" class="chip" data-end="3">In 3 days</button><button type="button" class="chip" data-end="7">In 1 week</button><button type="button" class="chip" data-end="30">In 30 days</button><button type="button" class="chip" data-end="x">No end</button></div>
        <div class="col-12"><div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="f_cd" ${base.show_countdown ? 'checked' : ''}><label class="form-check-label" for="f_cd">Show a countdown to the end date</label></div></div>
        <div class="col-sm-6"><label class="form-label" for="f_freq">How often a visitor sees it</label>${sel('f_freq', FREQ, base.frequency)}</div>
        <div class="col-sm-6"><label class="form-label" for="f_delay">Show after (seconds)</label><input type="number" min="0" max="60" class="form-control" id="f_delay" value="${esc(base.delay_seconds)}"></div>
        <div class="col-sm-6"><label class="form-label" for="f_lang">Language shown first</label>${sel('f_lang', [['auto', 'Automatic (visitor’s language)'], ['en', 'English'], ['sw', 'Kiswahili']], base.default_lang)}</div>
        <div class="col-sm-6"><label class="form-label" for="f_prio">Priority (0 to 99)</label><input type="number" min="0" max="99" class="form-control" id="f_prio" value="${esc(base.priority)}"><div class="form-text">Higher shows first when several are live.</div></div>
        ${e ? '<div class="col-12"><div class="form-check"><input class="form-check-input" type="checkbox" id="f_reshow"><label class="form-check-label" for="f_reshow">Show again to visitors who already closed it</label></div></div>' : ''}</div>
    </div><div class="col-lg-5"><div style="position:sticky;top:0"><label class="form-label">Live preview</label>${previewShell()}</div></div></div>`,
      footer: `<button class="btn btn-soft" data-bs-dismiss="modal">Cancel</button>${e ? '' : '<button class="btn btn-soft" id="saveDraft">Save as paused</button>'}<button class="btn btn-fb" id="save">${e ? 'Save changes' : 'Publish'}</button>` });
    const f = id => m.el.querySelector('#' + id); const val = id => f(id).value;
    let image = base.image_url || '';
    const read = () => ({ kind: val('f_kind'), layout: val('f_layout'), display_style: (m.el.querySelector('[name=f_display]:checked') || {}).value || 'popup', title: val('f_title').trim(), title_sw: val('f_title_sw').trim(), body: val('f_body').trim(), body_sw: val('f_body_sw').trim(), badge: val('f_badge').trim(), badge_sw: val('f_badge_sw').trim(), promo_code: val('f_promo').trim(), image_url: image, cta_type: val('f_cta'), cta_label: val('f_cta_label').trim(), cta_label_sw: val('f_cta_label_sw').trim(), cta_url: val('f_url').trim(), cta_message: val('f_msg').trim(), show_countdown: f('f_cd').checked, frequency: val('f_freq'), delay_seconds: Number(val('f_delay')) || 0, default_lang: val('f_lang'), priority: Number(val('f_prio')) || 0, starts_local: val('f_start'), ends_local: val('f_end') });
    let redraw = () => {}; let tm; const refresh = () => { clearTimeout(tm); tm = setTimeout(() => redraw(), 180); };
    const sync = () => { const v = read(); f('urlBox').classList.toggle('d-none', v.cta_type !== 'link'); f('msgBox').classList.toggle('d-none', v.cta_type !== 'whatsapp'); f('layoutBox').classList.toggle('d-none', v.display_style !== 'popup'); };
    m.el.addEventListener('input', () => { sync(); refresh(); }); m.el.addEventListener('change', () => { sync(); refresh(); }); sync();
    mountPreview(m.el, read).then(d => { redraw = d; });
    m.el.querySelectorAll('[data-lt]').forEach(b => b.onclick = () => { m.el.querySelectorAll('[data-lt]').forEach(x => x.classList.toggle('active', x === b)); m.el.querySelectorAll('[data-lp]').forEach(p => p.classList.toggle('d-none', p.dataset.lp !== b.dataset.lt)); });
    m.el.querySelectorAll('[data-end]').forEach(b => b.onclick = () => { f('f_end').value = b.dataset.end === 'x' ? '' : endOfDayLocal(Number(b.dataset.end)); if (b.dataset.end === 'x') f('f_cd').checked = false; refresh(); });
    const setImg = u => { image = u; f('imgBox').innerHTML = u ? `<img src="${esc(u)}" alt="" style="width:100%;height:100%;object-fit:cover">` : '<i class="bi bi-image fs-4"></i>'; f('rmImg').classList.toggle('d-none', !u); refresh(); };
    f('pickImg').onclick = () => f('f_file').click(); f('rmImg').onclick = () => setImg('');
    f('f_file').onchange = async ev => { const file = ev.target.files[0]; if (!file) return; try { f('imgBox').innerHTML = '<div class="spinner-border spinner-border-sm"></div>'; const data = await resizeImage(file, 1100); const up = await post('/b/announcements/upload', { data }); setImg(up.url); } catch (x) { fail(x); setImg(image); } };
    m.el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      const t = TEMPLATES.find(x => x.id === b.dataset.t); const sh = ctx.biz.short_name; const rp = s => String(s || '').replace(/\{shop\}/g, sh);
      f('f_kind').value = t.kind; f('f_layout').value = t.layout; const dr = m.el.querySelector(`[name=f_display][value=${t.display_style}]`); if (dr) dr.checked = true;
      f('f_title').value = rp(t.title); f('f_title_sw').value = rp(t.title_sw); f('f_body').value = rp(t.body); f('f_body_sw').value = rp(t.body_sw); f('f_badge').value = t.badge || ''; f('f_badge_sw').value = t.badge_sw || '';
      f('f_cta').value = t.cta_type; f('f_cta_label').value = t.cta_label || ''; f('f_cta_label_sw').value = t.cta_label_sw || ''; f('f_cd').checked = !!t.show_countdown; f('f_freq').value = t.frequency;
      f('f_end').value = t.days ? endOfDayLocal(t.days) : ''; f('f_start').value = ''; sync(); refresh();
    });
    const submit = async (status, btn) => {
      const body = { ...read(), status }; if (e) body.reshow = f('f_reshow').checked;
      if (!body.title) return fail(new Error('Give the announcement a title.'));
      const old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Saving…';
      try { if (e) await put('/b/announcements/' + r.id, body); else await post('/b/announcements', body); ok(e ? 'Announcement saved' : status === 'paused' ? 'Saved as paused' : 'Announcement published', status === 'paused' ? 'It will not show on your website until you publish it.' : 'Visitors will see it the next time they open your website.'); m.close(); load(); }
      catch (x) { fail(x); btn.disabled = false; btn.innerHTML = old; }
    };
    f('save').onclick = ev => submit('active', ev.currentTarget); if (!e) f('saveDraft').onclick = ev => submit('paused', ev.currentTarget);
  }

  $('#newBtn').onclick = () => form();
  await load();
}
