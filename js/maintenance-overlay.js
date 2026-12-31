/**
 * Platform maintenance overlay.
 * - Full blocking overlay when stop_admins is active (users stay logged in; only UI is blocked).
 * - Soft top banner when soft_notice mode.
 * Polls /auth/maintenance and reacts to 503 MAINTENANCE responses from the API layer.
 */
import { API_BASE } from './config.js';
import { session } from './api.js';

const POLL_MS = 30000;
let state = null;
let root = null;
let timer = null;
let countdownTimer = null;
let pollTimer = null;
let lastActive = false;

function ensureCss() {
  if (document.getElementById('mm-css')) return;
  const l = document.createElement('link');
  l.id = 'mm-css';
  l.rel = 'stylesheet';
  l.href = 'css/maintenance.css';
  document.head.appendChild(l);
}

function starsHtml() {
  const n = 28;
  let h = '';
  for (let i = 0; i < n; i++) {
    const t = Math.random() * 100, l = Math.random() * 100, d = (Math.random() * 2).toFixed(2);
    h += `<span style="top:${t}%;left:${l}%;animation-delay:${d}s"></span>`;
  }
  return h;
}

function sceneHtml() {
  return `
  <div class="mm-scene" aria-hidden="true">
    <div class="mm-stars">${starsHtml()}</div>
    <div class="mm-cone mm-c1"></div>
    <div class="mm-cone mm-c2"></div>
    <div class="mm-worker mm-w1">
      <div class="mm-hat"></div><div class="mm-head"></div><div class="mm-body"></div><div class="mm-legs"></div>
      <div class="mm-shovel"></div>
    </div>
    <div class="mm-wb">
      <div class="mm-wb-bin"></div><div class="mm-wb-leg"></div><div class="mm-wb-leg2"></div>
      <div class="mm-wb-wheel"></div><div class="mm-wb-handle"></div>
    </div>
    <div class="mm-worker mm-w2">
      <div class="mm-hat"></div><div class="mm-head"></div><div class="mm-body"></div><div class="mm-legs"></div>
      <div class="mm-shovel"></div>
    </div>
    <div class="mm-dust"><span></span><span></span><span></span><span></span></div>
    <div class="mm-ground"></div>
  </div>`;
}

function pad(n) { return String(Math.max(0, n)).padStart(2, '0'); }

function remainingParts(iso) {
  if (!iso) return null;
  const ms = Date.parse(iso) - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return { h: 0, m: 0, s: 0, done: true };
  const s = Math.floor(ms / 1000);
  return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60, done: false };
}

function renderCountdown(el, iso) {
  const p = remainingParts(iso);
  if (!p) { el.innerHTML = ''; return; }
  if (p.done) {
    el.innerHTML = `<div class="mm-cd-unit" style="min-width:auto;padding:10px 16px"><div class="mm-cd-num" style="font-size:1rem">Wrapping up…</div></div>`;
    return;
  }
  el.innerHTML = `
    <div class="mm-cd-unit"><div class="mm-cd-num">${pad(p.h)}</div><div class="mm-cd-label">Hours</div></div>
    <div class="mm-cd-unit"><div class="mm-cd-num">${pad(p.m)}</div><div class="mm-cd-label">Min</div></div>
    <div class="mm-cd-unit"><div class="mm-cd-num">${pad(p.s)}</div><div class="mm-cd-label">Sec</div></div>`;
}

function mountFull(st) {
  ensureCss();
  if (!root) {
    root = document.createElement('div');
    root.id = 'mm-root';
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'mm-title');
    document.body.appendChild(root);
  }
  const title = st.title || 'We will be right back';
  const msg = st.message || 'FBBMS is undergoing scheduled maintenance.';
  root.className = 'mm-overlay';
  root.innerHTML = `
    <div class="mm-card">
      ${sceneHtml()}
      <div class="mm-badge"><i class="bi bi-cone-striped"></i> Maintenance in progress</div>
      <h1 class="mm-title" id="mm-title">${escapeHtml(title)}</h1>
      <p class="mm-msg">${escapeHtml(msg)}</p>
      <div class="mm-safe"><i class="bi bi-shield-check"></i><div><strong>Your data is safe.</strong> We never delete or alter your business records during maintenance. Everything will be exactly as you left it.</div></div>
      <div class="mm-countdown" id="mm-cd"></div>
      <p class="mm-hint">You are still signed in. This screen will clear automatically when maintenance ends.<br><strong>Developers</strong> can continue working as usual.</p>
    </div>`;
  startCountdown(st.estimated_end);
  document.body.style.overflow = 'hidden';
}

function mountSoft(st) {
  ensureCss();
  if (!root) {
    root = document.createElement('div');
    root.id = 'mm-root';
    document.body.appendChild(root);
  }
  root.className = 'mm-overlay mm-soft';
  const msg = st.message || 'Scheduled maintenance is planned.';
  root.innerHTML = `
    <div class="mm-card" style="padding:0;background:transparent;border:none;box-shadow:none;width:min(640px,100%)">
      <div class="mm-banner">
        <i class="bi bi-cone-striped"></i>
        <div class="mm-banner-msg">${escapeHtml(msg)}</div>
        <div class="mm-banner-cd" id="mm-cd-soft"></div>
      </div>
    </div>`;
  const tick = () => {
    const el = document.getElementById('mm-cd-soft');
    if (!el) return;
    const p = remainingParts(st.estimated_end);
    if (!p) { el.textContent = ''; return; }
    if (p.done) { el.textContent = 'Soon'; return; }
    el.textContent = `${pad(p.h)}:${pad(p.m)}:${pad(p.s)}`;
  };
  tick();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(tick, 1000);
}

function startCountdown(iso) {
  const el = () => document.getElementById('mm-cd');
  const tick = () => { const n = el(); if (n) renderCountdown(n, iso); };
  tick();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(tick, 1000);
}

function unmount() {
  clearInterval(countdownTimer);
  countdownTimer = null;
  if (root) { root.remove(); root = null; }
  document.body.style.overflow = '';
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function apply(st) {
  state = st;
  const was = lastActive;
  lastActive = !!(st && st.active);
  if (!st || !st.active) {
    unmount();
    if (was) {
      // Maintenance just ended — gentle refresh of data surfaces
      try { window.dispatchEvent(new CustomEvent('fbbms:maintenance-end')); } catch (_) {}
    }
    return;
  }
  // Developers are never blocked by the overlay (they manage maintenance)
  const isDev = !!(window.__fbbms_is_dev);
  if (isDev) {
    // Show a soft banner only so the developer knows mode is on
    mountSoft({ ...st, message: (st.message || 'Maintenance is ON') + ' (you are a Developer — full access retained)' });
    return;
  }
  if (st.stop_admins) mountFull(st);
  else if (st.soft || (!st.stop_admins && !st.stop_websites)) mountSoft(st);
  else mountFull(st);
}

export function showFromError(detail) {
  if (detail && typeof detail === 'object') apply({ active: true, stop_admins: true, ...detail });
  else apply({ active: true, stop_admins: true, message: String(detail || 'Maintenance in progress'), title: 'We will be right back' });
}

export async function check() {
  try {
    const res = await fetch(API_BASE + '/auth/maintenance', { cache: 'no-store' });
    if (!res.ok) return;
    const st = await res.json();
    apply(st);
  } catch (_) { /* offline — leave current state */ }
}

export function startPolling() {
  ensureCss();
  check();
  clearInterval(pollTimer);
  pollTimer = setInterval(check, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

export function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
  unmount();
}

export function getState() { return state; }
