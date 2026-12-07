Direct download latest

load unpacked  :  https://github.com/finnuen/noCountdown/releases/latest/download/noCountdown.zip

# noCountdown

A Chromium extension that removes the *"please wait N seconds"* gate in front of
a download when that gate only exists in the page's own JavaScript.

Many download pages hold a button shut and count down to it, then unlock the
button and hand over a link that was available the whole time. The wait is an
advertisement, not a check: the file host answers on the first request. This
extension finishes that countdown immediately, so the button is already live
when the page appears.

It cannot help where the **server** waits — a link that is only valid after N
seconds, a page that polls until the host says *ready*, or a captcha. No browser
extension can, and this one does not pretend to.

## Install

1. Download and unzip `noCountdown.zip`, or clone this repository.
2. Open `chrome://extensions` (Edge: `edge://extensions`, Opera: `opera://extensions`).
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and pick the folder holding `manifest.json`.

The unzipped folder has the extension one level down, inside `noCountdown\`:
that is the one to pick, so unzipping does not scatter files into Downloads.

There is no `.crx`. Chrome and Opera on Windows refuse extensions installed
from outside the store, so a signed package would be a download that does
nothing. Load unpacked is the way in, and it is the same folder in every
Chromium browser.

The toolbar button shows the current site and switches the extension off for
it, without affecting anywhere else.

## What it does

**Speeds up the page's clock.** A content script runs at `document_start` in the
page's own world, before the page's scripts, and scales `Date`, `Date.now()`,
`performance.now()`, and timers between 500 ms and 3000 ms — the classic
one-second tick of a countdown. The page's time runs 25× faster, so a
70-second gate is over in about three. A page that waits for
`Date.now() >= unlockAt` unlocks on its first tick.

**Unlocks the control.** For themes that never check the countdown against
anything, the button is held shut by a class or a `disabled` attribute alone.
Those are removed directly, which finishes the gate instantly rather than in
three seconds. A control has to be *both* held shut *and* talking about seconds
for this to fire, so an ordinary disabled button is left alone.

**Reports the tab visible.** Several counters stop while you are looking at
another tab, so a countdown never ends in a background tab. This one does.

## What it will not do

- **Server-enforced waits.** If the host refuses the file until N seconds have
  passed, nothing here helps.
- **Captchas and proof-of-work.** Deliberately not touched.
- **Gates whose link is only created on completion.** The button unlocks, but a
  link that is assembled server-side at t=0 does not exist yet.
- **Pages that break under a fast clock.** Some sites compute animation or
  session timing from `Date.now()`. Switch the extension off for that site with
  the toolbar button; a reload applies the change.

## Permissions

`<all_urls>` is needed because a countdown gate gives no advance notice of
where it will appear. The extension reads nothing from a page and sends nothing
anywhere: no network requests, no analytics, no identifiers. Its only storage is
`chrome.storage.sync`, holding the on/off switch and the list of sites you
turned off.

## Development

```powershell
.\build.ps1 -KeepVersion     # build\noCountdown_v<version>.zip
.\build.ps1                   # bump the minor digit first
.\tools\make-icons.ps1        # redraw icons\*.png
```

The zip holds the extension under a `noCountdown\` folder, which is what
**Load unpacked** wants to be pointed at.

`AGENTS.md` describes the layout and the changes that are asked for most.
