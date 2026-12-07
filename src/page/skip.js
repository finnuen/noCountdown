/*
 * noCountdown — page side.
 *
 * This runs at document_start in the page's own world (MAIN), before the page's
 * scripts, because everything below patches globals the page is about to use.
 * Run any later and the page would already hold references to the real timers
 * and the real clock, and the patches would do nothing.
 *
 * There is no chrome.* here: this is a plain page script. It reports what it
 * did by marking <html data-nocd>, which src/content/bridge.js reads back.
 *
 * Two independent jobs:
 *   1. make the page's time pass faster, so a gate that is only a timer ends
 *      on its own in a fraction of a second;
 *   2. unlock download controls that are visibly held shut by a class or a
 *      disabled attribute, which covers the themes that never actually check
 *      the countdown on the server.
 */
(() => {
  'use strict';

  if (window.__noCountdown) return;
  Object.defineProperty(window, '__noCountdown', { value: 1 });

  // 25 page-seconds per real second. High enough that a 5-minute gate is over
  // in 12s, low enough that a page which does real work per tick still works.
  const FAST = 25;

  // Only delays in this range are compressed: the classic one-second tick of a
  // countdown. A 16ms animation frame or a 30s keepalive is left alone.
  const TICK_MIN = 500;
  const TICK_MAX = 3000;

  // Compression stops applying to timers created after this long. A gate shows
  // up in the first moments of a page; a heartbeat started later is not ours.
  const FRESH_MS = 120000;

  const realNow = Date.now;
  const realSetTimeout = window.setTimeout;
  const realSetInterval = window.setInterval;
  const born = realNow.call(Date);

  const stats = { timers: 0, unlocked: 0 };
  try {
    Object.defineProperty(window, '__noCountdownStats', { get: () => ({ ...stats }) });
  } catch (e) { /* not fatal */ }

  /* ---------------------------------------------------------------- clock */

  // A gate that waits for `Date.now() >= unlockAt` unlocks on its first tick,
  // because the page's clock has already run past the deadline.
  try {
    const RealDate = Date;
    const fake = () => born + (realNow.call(RealDate) - born) * FAST;

    function FastDate(...args) {
      if (new.target === undefined) return new RealDate(fake()).toString();
      if (args.length === 0) return new RealDate(fake());
      return new RealDate(...args);
    }
    FastDate.prototype = RealDate.prototype;
    FastDate.now = () => Math.floor(fake());
    FastDate.parse = RealDate.parse;
    FastDate.UTC = RealDate.UTC;

    window.Date = FastDate;

    const perf = window.performance;
    const realPerfNow = perf.now.bind(perf);
    const perfBase = realPerfNow();
    perf.now = () => perfBase + (realPerfNow() - perfBase) * FAST;
  } catch (e) { /* a page that froze Date keeps the real one */ }

  /* --------------------------------------------------------------- timers */

  const fresh = () => realNow.call(Date) - born < FRESH_MS;

  const compress = (delay) => {
    const ms = Number(delay);
    if (!Number.isFinite(ms) || ms < TICK_MIN || ms > TICK_MAX) return delay;
    if (!fresh()) return delay;
    stats.timers++;
    return Math.max(16, Math.round(ms / FAST));
  };

  window.setTimeout = function setTimeout(fn, delay, ...rest) {
    return realSetTimeout.call(window, fn, compress(delay), ...rest);
  };

  window.setInterval = function setInterval(fn, delay, ...rest) {
    return realSetInterval.call(window, fn, compress(delay), ...rest);
  };

  /* ----------------------------------------------------------- visibility */

  // Several themes stop counting while the tab is hidden, so a countdown never
  // finishes in a tab the user has switched away from. Report it visible.
  try {
    Object.defineProperty(Document.prototype, 'visibilityState', {
      configurable: true,
      get() { return 'visible'; },
    });
    Object.defineProperty(Document.prototype, 'hidden', {
      configurable: true,
      get() { return false; },
    });
  } catch (e) { /* ignored */ }

  /* ------------------------------------------------------------------ DOM */

  // Zing33 LeechPub — leechtop and the sites built on the same theme. The
  // countdown only holds a class whose whole effect is `pointer-events: none`;
  // the theme's own click handler fetches the real link, with no server check
  // at all. Removing the class is the entire fix.
  function unlockZing(root) {
    const locked = root.querySelectorAll('.go-download-direct.zing-disabled, .go-low-download.zing-disabled');
    for (const node of locked) {
      node.classList.remove('zing-disabled');
      if (!/download/i.test(node.textContent || '')) node.textContent = 'Download Now';
      stats.unlocked++;
    }
  }

  const COUNTDOWN = /(?:wait|waiting|loading|starting|ready|download)\D{0,24}?\d{1,3}\s*(?:s\b|secs?\b|seconds?\b|秒)/i;
  // Class names arrive both hyphenated (`zing-disabled`) and as a separate
  // token (`class="btn disabled"`), so each name is tested on its own rather
  // than the whole attribute.
  const LOCKED_CLASS = /(?:^|-)(?:disabled|locked|inactive)$/i;

  const isLocked = (node) =>
    node.disabled === true ||
    node.getAttribute('aria-disabled') === 'true' ||
    Array.from(node.classList).some((name) => LOCKED_CLASS.test(name));

  function unlock(node) {
    node.removeAttribute('disabled');
    node.removeAttribute('aria-disabled');
    node.disabled = false;
    for (const name of [...node.classList]) {
      if (/disabled|locked|inactive/i.test(name)) node.classList.remove(name);
    }
    node.style.pointerEvents = '';
    if (COUNTDOWN.test(node.textContent || '')) node.textContent = 'Download';
  }

  // Best effort for everything that is not a known theme: a control that is
  // both held shut and talking about seconds. Both halves are required, so an
  // ordinary disabled button on an ordinary page is left alone.
  function unlockGeneric(root) {
    for (const node of root.querySelectorAll('a[href], button, [role="button"]')) {
      if (!isLocked(node) || !COUNTDOWN.test(node.textContent || '')) continue;
      unlock(node);
      stats.unlocked++;
    }
  }

  /* ------------------------------------------------------------- schedule */

  function mark() {
    const html = document.documentElement;
    if (!html) return;
    html.dataset.nocd = '1';
    html.dataset.nocdUnlocked = String(stats.unlocked);
  }

  function sweep() {
    try { unlockZing(document); } catch (e) { /* ignored */ }
    try { unlockGeneric(document); } catch (e) { /* ignored */ }
    mark();
  }

  try { sweep(); } catch (e) { /* document is still empty this early */ }

  document.addEventListener('DOMContentLoaded', sweep, { once: true });
  for (const at of [50, 400, 1500, 4000]) {
    realSetTimeout.call(window, sweep, at);
  }

  // Buttons injected after load still get picked up, but not for long.
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    realSetTimeout.call(window, () => { queued = false; sweep(); }, 100);
  };

  try {
    const observer = new MutationObserver(queue);
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    }
    realSetTimeout.call(window, () => observer.disconnect(), 15000);
  } catch (e) { /* no observer is not fatal */ }
})();
