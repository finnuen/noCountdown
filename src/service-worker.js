/*
 * noCountdown — background.
 *
 * The page script cannot be a static content script, because a static one is
 * declared once and always runs; a site the user switched off has to be left
 * out instead. So the script is registered dynamically, and this worker keeps
 * that registration in step with the settings.
 *
 * A change applies to the next navigation of a page, not to one already open:
 * a script that has already patched a page cannot be removed from it.
 */
const SCRIPT_ID = 'nocd-page';
const PAGE_SCRIPT = 'src/page/skip.js';
const DEFAULTS = { enabled: true, disabledHosts: [] };

async function sync() {
  const settings = await chrome.storage.sync.get(DEFAULTS);
  const enabled = settings.enabled !== false;
  const blocked = Array.isArray(settings.disabledHosts) ? settings.disabledHosts : [];

  // registerContentScripts rejects a duplicate id, so the old one goes first.
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  } catch (e) { /* it was not registered */ }

  if (!enabled) return;

  const definition = {
    id: SCRIPT_ID,
    js: [PAGE_SCRIPT],
    matches: ['<all_urls>'],
    runAt: 'document_start',
    world: 'MAIN',
    allFrames: true,
    persistAcrossSessions: true,
  };
  // An empty excludeMatches is not worth sending to a strict parser.
  if (blocked.length) definition.excludeMatches = blocked.map((host) => `*://${host}/*`);

  try {
    await chrome.scripting.registerContentScripts([definition]);
  } catch (e) {
    console.error('noCountdown: could not register the page script', e);
  }
}

chrome.runtime.onInstalled.addListener(() => { sync(); });
chrome.runtime.onStartup.addListener(() => { sync(); });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  if (changes.enabled || changes.disabledHosts) sync();
});

// The worker is torn down and woken at any time; a wake is also a good moment
// to make sure the registration still reflects the settings.
sync();
