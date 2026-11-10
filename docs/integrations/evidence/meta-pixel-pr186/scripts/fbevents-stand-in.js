/*
 * STAND-IN for https://connect.facebook.net/en_US/fbevents.js
 * ----------------------------------------------------------------------------
 * This is NOT Meta's code. Meta's servers cannot be reached from the
 * verification sandbox, so the browser is served this file in place of the
 * real library. It does only what is needed to observe what the WMPC site asks
 * the library to do:
 *   - takes over the `fbq` queue exactly as the real library does
 *     (`fbq.callMethod`), and records every call in `window.__metaStandIn`;
 *   - on `init`, sets a first-party `_fbp` cookie, as the real library does;
 *   - on `track` / `trackSingle`, issues the image request the real library
 *     would issue to https://www.facebook.com/tr (the test harness answers it
 *     locally and logs it; nothing leaves the sandbox);
 *   - honours `fbq('consent', 'revoke' | 'grant')` by holding events while
 *     revoked, which is Meta's documented behaviour.
 * It proves what WMPC sends and when. It proves nothing about Meta's library
 * itself; that needs the Events Manager test in the runbook.
 */
(function () {
  var fbq = window.fbq;
  if (typeof fbq !== 'function') return;
  var S = (window.__metaStandIn = window.__metaStandIn || { standIn: true, calls: [], sent: [], held: [], consent: 'granted', pixelIds: [] });
  function send(pixelId, name, params, options) {
    var record = { pixelId: pixelId, event: name, params: params || {}, eventID: options && options.eventID };
    if (S.consent !== 'granted') { S.held.push(record); return; }
    S.sent.push(record);
    var query = 'id=' + encodeURIComponent(pixelId) + '&ev=' + encodeURIComponent(name) + '&eid=' + encodeURIComponent(record.eventID || '') + '&standin=1';
    Object.keys(record.params).forEach(function (key) { query += '&cd[' + encodeURIComponent(key) + ']=' + encodeURIComponent(String(record.params[key])); });
    new Image().src = 'https://www.facebook.com/tr?' + query;
  }
  function handle(args) {
    args = Array.prototype.slice.call(args);
    S.calls.push(JSON.parse(JSON.stringify(args)));
    var method = args[0];
    if (method === 'init') {
      S.pixelIds.push(String(args[1]));
      if (document.cookie.indexOf('_fbp=') === -1) document.cookie = '_fbp=fb.1.' + Date.now() + '.STANDIN; path=/; max-age=7776000; SameSite=Lax';
    } else if (method === 'consent') {
      S.consent = args[1] === 'revoke' ? 'revoked' : 'granted';
    } else if (method === 'track') {
      S.pixelIds.forEach(function (id) { send(id, args[1], args[2], args[3]); });
    } else if (method === 'trackSingle') {
      send(String(args[1]), args[2], args[3], args[4]);
    }
  }
  fbq.callMethod = function () { handle(arguments); };
  var queued = fbq.queue || [];
  fbq.queue = [];
  for (var i = 0; i < queued.length; i += 1) handle(queued[i]);
})();
