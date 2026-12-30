// The live parts of the Programs page: "Running in the next 7 days", and the "Booking now" line
// under each program. The descriptions are plain text in programs.html: edit them there.
// This reads the same public schedule as the booking page (my.lightsteelhockey.com/book.html),
// so the two always match. The key below is the public one the booking page uses.
// If it can't be read, the page still works: the descriptions and links to /book stay.
(function () {
  var API = 'https://kibcclhskyaodwcjzojc.supabase.co/rest/v1/rpc/public_schedule';
  var KEY = 'sb_publishable_z0CO60nSl8iZ0Eu7T4XvCQ_BQQdinCl';
  var BOOK = 'https://my.lightsteelhockey.com/book.html';
  // B.C. stays on UTC-7 all year (since March 2026). A device too old to know that would show
  // every time an hour early, so it gets the fixed offset instead. Same guard as Forge's bctime.js.
  var TZ = (function () {
    try { return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Vancouver', hour: 'numeric', hourCycle: 'h23' }).format(new Date(Date.UTC(2026, 11, 15, 20))) === '13' ? 'America/Vancouver' : 'Etc/GMT+7'; }
    catch (e) { return 'Etc/GMT+7'; }
  })();
  var MOST = 6;   // the most programs in "Running in the next 7 days"
  // Which Forge programs belong to which description, by name. A new name needs a line here.
  var MATCH = {
    'shooting-and-scoring': /shooting & scoring/i,
    'lightspeed-gym': /gym training/i,
    'power-skating': /power skating/i,
    'forward-skills': /forward/i,
    'd-skills': /\bD[ -]skills/i,
    'camps': /camp\b/i
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dateOf(ts) { return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).replace(/\./g, ''); }
  function timeOf(ts) { return new Date(ts).toLocaleTimeString('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).replace(/\./g, '').toLowerCase(); }
  function key(ts) { return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }); }
  function plus(k, n) { return new Date(new Date(k + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10); }
  function and(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  function week(list, today) {
    var seen = {}, last = plus(today, 6);   // today and the next six days, like "This week" on the booking page
    var now = list.filter(function (s) { return key(s.starts_at) <= last && !seen[s.program_id] && (seen[s.program_id] = 1); }).slice(0, MOST);
    if (!now.length) return;
    document.getElementById('week').innerHTML = now.map(function (s) {
      return '<li><div><b>' + esc(s.name) + '</b><span>' + dateOf(s.starts_at) + ', ' + timeOf(s.starts_at) + '</span></div>'
        + '<a class="btn btn-sm" href="' + BOOK + '?s=' + s.session_id + '&amp;p=' + s.program_id + '" aria-label="Book ' + esc(s.name) + '">Book</a></li>';
    }).join('');
    document.getElementById('this-week').hidden = false;
  }

  function live(list) {
    document.querySelectorAll('[data-live]').forEach(function (box) {
      var mine = list.filter(function (s) { return (box.dataset.live === 'camps' && s.kind === 'camp') || MATCH[box.dataset.live].test(s.name); });
      var p = document.createElement('p');
      if (!mine.length) { p.textContent = 'No dates open right now.'; box.replaceChildren(p); return; }
      var ages = [];
      mine.forEach(function (s) { (s.name.match(/U\d+/g) || []).forEach(function (a) { if (ages.indexOf(a) < 0) ages.push(a); }); });
      ages.sort(function (a, b) { return a.slice(1) - b.slice(1); });
      p.textContent = 'Booking now' + (ages.length ? ' for ' + and(ages) : '') + '. Next: ' + dateOf(mine[0].starts_at) + '.';
      box.prepend(p);
    });
  }

  var today = key(Date.now());
  fetch(API, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_from: today, p_to: plus(today, 365) }) })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (all) {
      // Still to come, with a spot open. Private lessons and private groups are never listed here.
      var list = all.filter(function (s) { return s.kind !== 'private' && !/private/i.test(s.name) && new Date(s.starts_at) > new Date() && (s.spots_left > 0 || s.goalie_spots_left > 0); });
      list.sort(function (a, b) { return new Date(a.starts_at) - new Date(b.starts_at) || a.name.localeCompare(b.name); });
      week(list, today); live(list);
    })
    .catch(function () { /* the page stands on its own */ });
})();
