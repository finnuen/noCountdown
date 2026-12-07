/*
 * noCountdown — popup.
 *
 * The only place the extension asks for access. A site is turned on here, the
 * permission for that one origin is granted here, and the host is written to
 * `hosts`; src/service-worker.js turns that list into registrations.
 *
 * Nothing else in the extension can cause a page to be touched, which is the
 * point: a site that was never turned on is never patched.
 */
const $ = (id) => document.getElementById(id);
const DEFAULTS = { enabled: true, hosts: [] };

let current = { host: '', tabId: 0 };

const patternOf = (host) => `*://${host}/*`;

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

// What the page script recorded in <html data-nocd>. Reading it needs only the
// active tab, which the toolbar click already grants.
async function readMarks(tabId) {
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => ({
        ran: document.documentElement.dataset.nocd === '1',
        unlocked: Number(document.documentElement.dataset.nocdUnlocked || 0),
      }),
    });
    return result?.result ?? null;
  } catch {
    return null;
  }
}

async function enableHere() {
  const host = current.host;
  if (!host) return;

  // The permission prompt has to happen while the click is still the gesture,
  // so this is the first await in the handler. An await before it breaks the
  // chain and Chrome refuses the request.
  const granted = await chrome.permissions.request({ origins: [patternOf(host)] });
  if (!granted) {
    $('status').textContent = 'Not turned on.';
    return;
  }

  const settings = await chrome.storage.sync.get(DEFAULTS);
  await chrome.storage.sync.set({ hosts: [...new Set([...settings.hosts, host])] });
  await render();
}

async function disableHere() {
  const host = current.host;
  if (!host) return;

  const settings = await chrome.storage.sync.get(DEFAULTS);
  await chrome.storage.sync.set({ hosts: settings.hosts.filter((h) => h !== host) });
  // Off means off: the site is not left holding a granted permission.
  await chrome.permissions.remove({ origins: [patternOf(host)] }).catch(() => {});
  await render();
}

async function render() {
  const settings = await chrome.storage.sync.get(DEFAULTS);
  const tab = await activeTab();
  const host = hostOf(tab?.url ?? '');
  current = { host, tabId: tab?.id ?? 0 };

  $('version').textContent = `v${chrome.runtime.getManifest().version}`;
  $('global-toggle').checked = settings.enabled !== false;

  if (!host) {
    $('site-card').hidden = true;
    $('not-a-page').hidden = false;
    return;
  }

  const enabled = settings.enabled !== false;
  const on = settings.hosts.includes(host);

  $('not-a-page').hidden = true;
  $('site-card').hidden = false;
  $('host').textContent = host;
  $('site-switch').hidden = !on;
  $('enable').hidden = on;
  $('site-toggle').checked = on;
  $('site-toggle').disabled = !enabled;
  $('enable').disabled = !enabled;

  let status;
  if (!enabled) {
    status = 'Paused everywhere.';
  } else if (!on) {
    status = 'Not turned on for this site.';
  } else {
    const marks = await readMarks(current.tabId);
    if (!marks || !marks.ran) status = 'Reload to apply.';
    else if (marks.unlocked > 0) status = `Skipped ${marks.unlocked} gate${marks.unlocked === 1 ? '' : 's'}.`;
    else status = 'Watching this page.';
  }
  $('status').textContent = status;
}

$('enable').addEventListener('click', () => { enableHere(); });

$('site-toggle').addEventListener('change', (e) => {
  if (e.target.checked) enableHere();
  else disableHere();
});

$('global-toggle').addEventListener('change', async (e) => {
  await chrome.storage.sync.set({ enabled: e.target.checked });
  await render();
});

render();
