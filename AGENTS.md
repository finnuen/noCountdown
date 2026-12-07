# AGENTS.md

A Manifest V3 extension for Chrome and other Chromium browsers that removes
"wait N seconds" gates from download pages. It patches the page's clock and
timers at `document_start`, and unlocks download controls that are held shut by
a CSS class or a `disabled` attribute. It cannot shorten a wait the server
enforces, and does not touch captchas.

## Build and run

```powershell
.\build.ps1 -KeepVersion      # writes build\noCountdown_v<version>.zip and prints the path
.\build.ps1                   # same, but bumps the minor version first (1.0 -> 1.1)
.\tools\make-icons.ps1        # redraws icons\16.png .. 128.png
```

No dependencies: Windows PowerShell 5.1 and `System.IO.Compression`, both
present on any Windows install.

There is no `.crx` and no signing key. Chrome and Opera on Windows refuse an
extension installed from outside the store, so a signed package would be a
download that does nothing; the zip and **Load unpacked** are the only path, and
they work in every Chromium browser. Do not add a `.crx` step back.

To try it, load the project folder itself with `chrome://extensions` →
Developer mode → **Load unpacked**. Chrome picks up a change to `src/` on the
next reload of the extension; `manifest.json` changes need the reload too.

There is no automated test. The check is manual and takes a minute: open a page
with a countdown, confirm the toolbar popup says *Skipped*, and confirm the
download button is live before the countdown would have finished.

## Layout

```
manifest.json              MV3 manifest; the version lives here and nowhere else
build.ps1                  packs build\noCountdown_v<version>.zip
src/page/skip.js           runs in the page's world at document_start: clock, timers, unlock
src/content/bridge.js      isolated world; answers the popup about the current page
src/service-worker.js      registers skip.js per settings, and unregisters it per site
src/popup/                 toolbar popup: per-site switch, global switch
tools/make-icons.ps1       draws the icons from code
icons/                     generated PNGs, do not edit by hand
```

## What must keep working

- **`skip.js` runs before the page's scripts.** It is registered with
  `world: 'MAIN'` and `runAt: 'document_start'`. A page script that captured
  `Date.now` or `setInterval` before it would keep the real ones, and the gate
  would not move. Do not move this work into the isolated world.
- **The popup never edits the page.** It writes settings; the service worker
  turns them into a registration. Nothing runs in a page that the user switched
  off.
- **A gate is only unlocked when it is both held shut and counting.** Removing
  `disabled` from a button that has nothing to do with a countdown breaks sites.
- **`skip.js` must never throw into the page.** Every block is wrapped: a
  script that throws at `document_start` can take the page's own scripts down
  with it.

## Do not edit

- `icons/*.png` — written by `tools/make-icons.ps1`
- `build/` — build output, rewritten on each run

## Recipes

**Teach it another theme.** In `src/page/skip.js`, add a function next to
`unlockZing` that finds the theme's held-shut control, and call it from
`sweep()`. Keep it to the theme's own class names: the generic pass in
`unlockGeneric` is the fallback, and a theme rule is what you write when the
generic one cannot see the control. Then note the theme in `CHANGELOG.md`.

**Change the speed.** `FAST` at the top of `skip.js`. `TICK_MIN`/`TICK_MAX` bound
which timer delays are compressed; widening them catches more countdowns and
more of everything else. `FRESH_MS` stops compression for timers created later
in a page's life, which keeps a long-running tab from ticking a heartbeat 25×
for hours.

**Add a setting.** The shape is: the default in `DEFAULTS` in
`src/service-worker.js` and in `src/popup/popup.js`, the control in
`src/popup/popup.html`, the read and write in `popup.js`, and — if the page
script needs it — a change to the registration in `sync()` in
`service-worker.js`, because `skip.js` cannot reach `chrome.storage` from the
page's world.

## The one thing that looks like a bug

A change to the switch does not reach a page that is already open: a
`document_start` script that has run cannot be removed from the document it
patched. Every change applies on the next navigation, which is why the popup
says so. Do not try to undo a patch on a live page; reload is the answer.
