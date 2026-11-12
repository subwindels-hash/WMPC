// WMPC verification stand-in for Google's tag (gtag.js). THIS IS NOT GOOGLE'S CODE.
//
// The verification sandbox cannot reach Google. The harness answers every request for
// https://www.googletagmanager.com/gtag/js with this file, so that a real browser can be watched
// doing what WMPC's page code asks of Google's tag — in what order, with what data, and when not.
//
// It follows what Google documents about gtag.js, as far as this integration relies on it:
//   - it works through window.dataLayer, and reads `arguments` objects only (that is what gtag()
//     pushes); anything else on the queue is not a command for it;
//   - consent: an `update` outranks a `default`; a type nobody has set counts as granted;
//   - `config` adds a destination, in the groups it names or else in `default`. Unless it says
//     `send_page_view: false`, a page view is sent straight away with the browser's own address
//     and title — the thing this integration must never let happen;
//   - `event` goes to the destinations or groups named in `send_to`, or else to `default`;
//   - window['ga-disable-<id>'] === true: nothing is sent for that destination;
//   - Google Analytics' cookies (`_ga`, `_ga_<stream>`) exist only while analytics storage is granted,
//     and are set for a Google Analytics destination (`G-…`) only. A second request for this script,
//     for another ID, adds nothing: one tag works through the one queue for every destination.
//
// Whether Google's real tag behaves this way is exactly what this cannot show. That is what the
// console runbook is for (docs/integrations/google-analytics-console-runbook.md).
//
// What is "sent" is a request to https://www.google-analytics.com/g/collect, which the harness
// answers locally and writes to its log. Nothing leaves the machine.
(function () {
  'use strict';
  var w = window;
  if (w.__googleTagStandIn) { w.__googleTagStandIn.loads += 1; return; }
  var TYPES = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'];
  var state = (w.__googleTagStandIn = {
    standIn: true,
    loads: 1,
    src: (document.currentScript && document.currentScript.src) || '',
    commands: [],  // every gtag command, in the order it was worked through
    ignored: 0,    // queue entries that are not gtag commands
    hits: [],      // what was sent: { to, name, params, consent, automatic, path }
    held: [],      // what was not sent, and why
    defaults: {},
    updates: {},
    targets: {},
    globals: {},
    cookiesSet: [],
  });

  function consent() {
    var out = {};
    TYPES.forEach(function (type) { out[type] = state.updates[type] || state.defaults[type] || 'granted'; });
    return out;
  }
  state.consent = consent;

  function plain(value) {
    try { return JSON.parse(JSON.stringify(value)); } catch (error) { return String(value); }
  }

  function hasCookie(name) {
    return document.cookie.split('; ').some(function (part) { return part.indexOf(name + '=') === 0; });
  }
  function setCookie(name, value) {
    document.cookie = name + '=' + value + '; path=/; max-age=63072000; SameSite=Lax';
    state.cookiesSet.push(name);
  }
  function cookiesFor(id) {
    // Google Analytics' cookies belong to a Google Analytics destination. A Google Ads destination
    // (AW-…) on the same tag keeps cookies of its own, which this stand-in does not model.
    if (!/^G-/.test(String(id))) return;
    if (w['ga-disable-' + id] === true || consent().analytics_storage !== 'granted') return;
    var now = Math.floor(Date.now() / 1000);
    if (!hasCookie('_ga')) setCookie('_ga', 'GA1.1.' + Math.floor(Math.random() * 2147483647) + '.' + now);
    var stream = '_ga_' + String(id).replace(/^G-/, '');
    if (!hasCookie(stream)) setCookie(stream, 'GS1.1.' + now + '.1.0.' + now + '.0.0.0');
  }

  function send(id, name, params, automatic) {
    if (w['ga-disable-' + id] === true) { state.held.push({ to: id, name: name, why: 'ga-disable' }); return; }
    var now = consent();
    cookiesFor(id);
    var hit = { to: id, name: name, params: plain(params), consent: now, automatic: Boolean(automatic), path: w.location.pathname };
    state.hits.push(hit);
    var query = [
      'v=2',
      'tid=' + encodeURIComponent(id),
      'en=' + encodeURIComponent(name),
      'dl=' + encodeURIComponent(String(hit.params.page_location === undefined ? '' : hit.params.page_location)),
      'dr=' + encodeURIComponent(String(hit.params.page_referrer === undefined ? '' : hit.params.page_referrer)),
      'dt=' + encodeURIComponent(String(hit.params.page_title === undefined ? '' : hit.params.page_title)),
      // As Google documents the parameter: G1<ad_storage><analytics_storage>, 1 = granted.
      'gcs=G1' + (now.ad_storage === 'granted' ? '1' : '0') + (now.analytics_storage === 'granted' ? '1' : '0'),
      'auto=' + (automatic ? '1' : '0'),
    ].join('&');
    try {
      w.fetch('https://www.google-analytics.com/g/collect?' + query, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ params: hit.params, consent: now }) })
        .catch(function () { /* answered locally by the harness; a failure changes nothing here */ });
    } catch (error) { /* never affect the page */ }
  }

  function work(entry) {
    if (Object.prototype.toString.call(entry) !== '[object Arguments]') { state.ignored += 1; return; }
    var command = Array.prototype.slice.call(entry);
    state.commands.push(plain(command));
    var verb = command[0];
    var first = command[1];
    var second = command[2] === undefined || command[2] === null ? {} : command[2];
    if (verb === 'consent' && (first === 'default' || first === 'update')) {
      TYPES.forEach(function (type) {
        if (typeof second[type] === 'string') (first === 'default' ? state.defaults : state.updates)[type] = second[type];
      });
    } else if (verb === 'config' && typeof first === 'string') {
      var config = {};
      Object.keys(second).forEach(function (key) { if (key !== 'groups') config[key] = second[key]; });
      var known = Object.prototype.hasOwnProperty.call(state.targets, first);
      state.targets[first] = { groups: second.groups === undefined ? ['default'] : [].concat(second.groups).map(String), config: config };
      if (config.send_page_view !== false) {
        // What Google's tag does when it is not told otherwise: a page view of its own, with the
        // browser's address, title and referrer where the configuration gives none.
        send(first, 'page_view', {
          page_location: config.page_location === undefined ? w.location.href : config.page_location,
          page_title: config.page_title === undefined ? document.title : config.page_title,
          page_referrer: config.page_referrer === undefined ? document.referrer : config.page_referrer,
        }, true);
      } else if (!known) {
        cookiesFor(first);
      }
    } else if (verb === 'set') {
      if (typeof first === 'string') state.globals[first] = plain(second);
      else if (first && typeof first === 'object') Object.keys(first).forEach(function (key) { state.globals[key] = plain(first[key]); });
    } else if (verb === 'event' && typeof first === 'string') {
      var params = {};
      Object.keys(second).forEach(function (key) { if (key !== 'send_to') params[key] = second[key]; });
      var destinations = [];
      var add = function (id) { if (destinations.indexOf(id) === -1) destinations.push(id); };
      if (second.send_to === undefined) {
        Object.keys(state.targets).forEach(function (id) { if (state.targets[id].groups.indexOf('default') !== -1) add(id); });
      } else {
        [].concat(second.send_to).map(String).forEach(function (named) {
          var id = named.split('/')[0];
          if (Object.prototype.hasOwnProperty.call(state.targets, id)) add(id);
          Object.keys(state.targets).forEach(function (other) { if (state.targets[other].groups.indexOf(named) !== -1) add(other); });
        });
      }
      if (destinations.length === 0) state.held.push({ to: null, name: first, why: 'no destination' });
      destinations.forEach(function (id) {
        var merged = {};
        [state.globals, state.targets[id].config, params].forEach(function (source) {
          Object.keys(source).forEach(function (key) { merged[key] = source[key]; });
        });
        delete merged.send_page_view;
        send(id, first, merged, false);
      });
    }
  }

  var queue = (w.dataLayer = Array.isArray(w.dataLayer) ? w.dataLayer : []);
  queue.slice().forEach(work);
  var inner = queue.push;
  queue.push = function () {
    var length = inner.apply(queue, arguments);
    for (var index = 0; index < arguments.length; index += 1) work(arguments[index]);
    return length;
  };
})();
