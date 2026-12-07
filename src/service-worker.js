/*
 * noCountdown — background.
 *
 * Nothing runs until the user turns the extension on for a site. That is a
 * whitelist: `hosts` in storage, and a host reaches it only after the popup
 * asked for that origin and the user granted it (src/popup/popup.js).
 *
 * This worker turns those hosts into content-script registrations, one per
 * host. A single registration on `<all_urls>` would be simpler and is exactly
 * what the design avoids: no page is patched until its origin is granted, so
 * an ordinary page — a video player, a shop, a mail client — is never touched.
 *
 * A change reaches the next navigation of a page, not one already open: a
 * document_start script that has run cannot be removed from the document it
 * patched.
 */
const PAGE_SCRIPT = 'src/page/skip.js';
const ID_PREFIX = 'nocd:';
// 1.0 registered a single script for every page under this id. An update has to
// take it away, or the all-sites behaviour outlives the redesign: dynamic
// registrations persist, so it would keep patching pages nobody turned on.
const LEGACY_IDS = ['nocd-page'];
const DEFAULTS = { enabled: true, hosts: [] };

const patternOf = (host) => `*://${host}/*`;

async function sync() {
  const settings = await chrome.storage.sync.get(DEFAULTS);
  const hosts = Array.isArray(settings.hosts) ? settings.hosts : [];

  // Rebuild from the settings each time. registerContentScripts rejects a
  // duplicate id, so every registration this worker owns goes first.
  try {
    const existing = await chrome.scripting.getRegisteredContentScripts();
    const mine = existing
      .filter((s) => s.id.startsWith(ID_PREFIX) || LEGACY_IDS.includes(s.id))
      .map((s) => s.id);
    if (mine.length) await chrome.scripting.unregisterContentScripts({ ids: mine });
  } catch (e) {
    console.error('noCountdown: could not clear registrations', e);
  }

  if (settings.enabled === false) return;

  for (const host of hosts) {
    const origins = [patternOf(host)];
    // The user can revoke a permission from the browser's own side; a host
    // list entry without the grant is not something to register.
    try {
      if (!(await chrome.permissions.contains({ origins }))) continue;
      await chrome.scripting.registerContentScripts([{
        id: ID_PREFIX + host,
        js: [PAGE_SCRIPT],
        matches: origins,
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: true,
        persistAcrossSessions: true,
      }]);
    } catch (e) {
      console.error(`noCountdown: could not register for ${host}`, e);
    }
  }
}

// One run at a time. A single click can set off several in a row — the storage
// change, the permission being added — and two overlapping runs unregister each
// other's registrations on the way through.
let chain = Promise.resolve();

function schedule() {
  chain = chain
    .then(() => sync())
    .catch((e) => console.error('noCountdown: sync failed', e));
}

chrome.runtime.onInstalled.addListener(() => { schedule(); });
chrome.runtime.onStartup.addListener(() => { schedule(); });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && (changes.enabled || changes.hosts)) schedule();
});

// The browser can grant or revoke an origin on its own — the popup closes while
// a permission prompt is up, or the user edits the list in the extensions page.
// Keep the whitelist honest either way, so a granted site works straight away
// and a revoked one does not stay listed as on.
const hostOfOrigin = (origin) => {
  const m = /^\*:\/\/([^/]+)\/\*$/.exec(origin);
  return m ? m[1] : '';
};

async function remember(add, drop) {
  const { hosts } = await chrome.storage.sync.get(DEFAULTS);
  const next = [...new Set([...hosts, ...add])].filter((h) => !drop.includes(h));
  // Compare the contents, not the length: adding one host while dropping
  // another leaves the count unchanged and the list different.
  const same = next.length === hosts.length && next.every((h, i) => h === hosts[i]);
  if (!same) await chrome.storage.sync.set({ hosts: next });
}

chrome.permissions.onAdded.addListener((perms) => {
  const add = (perms.origins || []).map(hostOfOrigin).filter(Boolean);
  if (add.length) remember(add, []);
  schedule();
});

chrome.permissions.onRemoved.addListener((perms) => {
  const drop = (perms.origins || []).map(hostOfOrigin).filter(Boolean);
  if (drop.length) remember([], drop);
  schedule();
});

// The worker is torn down and woken at any time; a wake is a good moment to
// make sure the registrations still reflect the settings.
schedule();
