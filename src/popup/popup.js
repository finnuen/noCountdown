/*
 * noCountdown — popup.
 *
 * Reads and writes the same two settings the service worker registers the page
 * script from: `enabled` and `disabledHosts`.
 */
const $ = (id) => document.getElementById(id);
const DEFAULTS = { enabled: true, disabledHosts: [] };

const hostOf = (url) => {
  try {
    const u = new URL(url);
    return u.protocol.startsWith('http') ? u.hostname : '';
  } catch {
    return '';
  }
};

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function pageStatus(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'nocd:status' }, { frameId: 0 });
  } catch {
    return null; // no content script here: chrome://, the web store, a PDF
  }
}

function describe(state) {
  if (!state.enabled) return 'Paused everywhere.';
  if (!state.siteOn) return 'Off for this site.';
  if (!state.page) return 'Reload to apply.';
  if (!state.page.ran) return 'Not running on this page.';
  if (state.page.unlocked > 0) return `Skipped ${state.page.unlocked} gate${state.page.unlocked === 1 ? '' : 's'}.`;
  return 'Watching this page.';
}

async function render() {
  const settings = await chrome.storage.sync.get(DEFAULTS);
  const tab = await activeTab();
  const host = hostOf(tab?.url ?? '');
  const page = host && tab?.id ? await pageStatus(tab.id) : null;

  $('version').textContent = `v${chrome.runtime.getManifest().version}`;
  $('global-toggle').checked = settings.enabled !== false;

  if (!host) {
    $('site-card').hidden = true;
    $('not-a-page').hidden = false;
    return;
  }

  const siteOn = !settings.disabledHosts.includes(host);
  $('not-a-page').hidden = true;
  $('site-card').hidden = false;
  $('host').textContent = host;
  $('site-toggle').checked = siteOn;
  $('site-toggle').disabled = !settings.enabled;
  $('status').textContent = describe({ enabled: settings.enabled !== false, siteOn, page });
}

async function toggleSite(on) {
  const host = $('host').textContent;
  if (!host) return;
  const { disabledHosts } = await chrome.storage.sync.get(DEFAULTS);
  const next = on
    ? disabledHosts.filter((h) => h !== host)
    : [...new Set([...disabledHosts, host])];
  await chrome.storage.sync.set({ disabledHosts: next });
  render();
}

async function toggleGlobal(on) {
  await chrome.storage.sync.set({ enabled: on });
  render();
}

$('site-toggle').addEventListener('change', (e) => toggleSite(e.target.checked));
$('global-toggle').addEventListener('change', (e) => toggleGlobal(e.target.checked));

render();
