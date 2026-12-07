/*
 * noCountdown — isolated world.
 *
 * Does no work of its own. It exists because src/page/skip.js runs in the
 * page's world, where chrome.* is not available, so this is the only way the
 * popup can ask what happened on the page it is looking at.
 */
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type !== 'nocd:status') return false;

  const data = document.documentElement?.dataset ?? {};
  reply({
    // absent when the page script was not registered for this site, or the
    // page has not been reloaded since the site was switched on
    ran: data.nocd === '1',
    unlocked: Number(data.nocdUnlocked ?? 0),
  });
  return true;
});
