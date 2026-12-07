# Changelog

## 1.3

- No user-visible change: the background worker now applies setting changes one
  at a time instead of overlapping, and compares the site list by content rather
  than by how many entries it holds.

## 1.2

- **The master switch says what it does**
  *Skip everywhere* stopped being true when the extension became a whitelist: it
  turns everything off, including the sites you did turn on. It now reads
  *Extension enabled*, with that consequence on the line underneath.

## 1.1

- **Nothing runs on a site until it is turned on there**
  The extension used to install its script on every page and let you switch
  sites off afterwards. Now the toolbar popup turns a site on and only that site
  is touched, so a video player, a shop or a mail client never has its clock,
  its timers or its visibility state rewritten.

- **Access is asked for one site at a time**
  The all-sites permission is gone. Turning a site on asks for that site and
  nothing else; turning it off gives the access back.

## 1.0

- First release.
- Countdowns that live only in the page are skipped: the page's clock and
  one-second timers run at 25×, and download controls held shut by a class or a
  `disabled` attribute are unlocked directly.
- Counters no longer pause when the tab is in the background.
- Per-site off switch in the toolbar popup.
