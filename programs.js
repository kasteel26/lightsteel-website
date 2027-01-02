// The live parts of the Programs page: "Running in the next 7 days", the season's name, the dates
// under each program, and each coach's next open private lesson. The descriptions are plain text in programs.html: edit them there.
// This reads the same public schedule as the booking page (my.lightsteelhockey.com/book.html),
// so the two always match. The key below is the public one the booking page uses.
// If it can't be read, the page still works: the descriptions and links to /book stay.
(function () {
  var API = 'https://kibcclhskyaodwcjzojc.supabase.co/rest/v1/rpc/';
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
    'gym': /gym training/i,
    'power-skating': /power skating/i,
    'forward-skills': /forward/i,
    'd-skills': /\bD[ -]skills/i
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dateOf(ts) { return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).replace(/\./g, ''); }
  function timeOf(ts) { return new Date(ts).toLocaleTimeString('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).replace(/\./g, '').toLowerCase(); }
  function key(ts) { return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }); }
  function plus(k, n) { return new Date(new Date(k + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10); }
  function and(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  function link(s) { return BOOK + '?s=' + s.session_id + '&amp;p=' + s.program_id; }

  function week(list, today) {
    var seen = {}, last = plus(today, 6);   // today and the next six days, like "This week" on the booking page
    var now = list.filter(function (s) { return key(s.starts_at) <= last && !seen[s.program_id] && (seen[s.program_id] = 1); }).slice(0, MOST);
    if (!now.length) return;
    document.getElementById('week').innerHTML = now.map(function (s) {
      return '<li><div><b>' + esc(s.name) + '</b><span>' + dateOf(s.starts_at) + ', ' + timeOf(s.starts_at) + '</span></div>'
        + '<a class="btn btn-sm" href="' + link(s) + '" aria-label="Book ' + esc(s.name) + '">Book</a></li>';
    }).join('');
    document.getElementById('this-week').hidden = false;
  }

  function live(list) {
    document.querySelectorAll('[data-live]').forEach(function (box) {
      var mine = list.filter(function (s) { return MATCH[box.dataset.live].test(s.name); });
      var p = document.createElement('p');
      if (!mine.length) { p.textContent = 'No dates open right now.'; box.replaceChildren(p); return; }
      // One link per age group, to its next session. Closing that session on the booking page shows the whole schedule.
      var next = {};
      mine.forEach(function (s) { (s.name.match(/U\d+/g) || []).forEach(function (a) { next[a] = next[a] || s; }); });
      var ages = Object.keys(next).sort(function (a, b) { return a.slice(1) - b.slice(1); });
      p.className = 'pg-ages';
      p.innerHTML = 'Next: ' + dateOf(mine[0].starts_at) + '.' + (ages.length ? ' Book: ' + ages.map(function (a) {
        return '<a href="' + link(next[a]) + '" aria-label="Book ' + esc(next[a].name) + '">' + a + '</a>'; }).join(' ') : '');
      box.prepend(p);
    });
  }

  // The seasons, by B.C. date: the current one comes first on the page and in
  // the buttons at the top, then the next ones in order. programs.html is written in winter order.
  // The weekly program cards sit under the current season, or under fall while it is summer.
  function season(md) {
    var ALL = [['Winter', 'Winter season', 'January to mid-March', 'winter-programs'], ['Spring', 'Spring season', 'April to June', 'spring-break'],
      ['Summer', 'Summer', 'July and August', 'summer-programs'], ['Fall', 'Fall season', 'September to December', 'fall-programs']];
    var now = md >= '12-19' || md < '03-15' ? 0 : md < '07-01' ? 1 : md < '09-01' ? 2 : 3, cards = now === 2 ? 3 : now;
    var order = [], buttons = '', $ = function (id) { return document.getElementById(id); };
    ALL.forEach(function (x) { $(x[3]).hidden = true; });
    ALL.slice(now).concat(ALL.slice(0, now)).forEach(function (x) {
      var has = x === ALL[cards];
      if (has) { $('season').innerHTML = x[1] + ' <span class="pg-when">(' + x[2] + ')</span>'; order.push('weekly'); }
      // Spring break camps are their own section, after the spring cards, and go once spring break is over.
      if (!has || (x[0] === 'Spring' && md <= '03-28')) order.push(x[3]);
      buttons += '<a class="btn btn-ghost" href="#' + (has ? 'weekly' : x[3]) + '">' + x[0] + '</a>';
    });
    $('seasons').innerHTML = buttons;
    order.forEach(function (id, i) {
      var el = $(id); el.hidden = false; el.classList.toggle('band-white', i % 2 === 0); el.classList.toggle('band-light', i % 2 === 1);
      $('private-lessons').before(el);
    });
  }

  var today = key(Date.now());
  season(today.slice(5));
  function ask(what, days) {
    return fetch(API + what, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_from: today, p_to: plus(today, days) }) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  // Private lessons: one link per coach, to that coach's next open time. The slot number is made
  // the same way as in Forge's book.js. With no times open, the way in is a text or a call.
  ask('public_slots', 60).then(function (slots) {
    var next = {};
    slots.filter(function (x) { return new Date(x.starts_at) > new Date(); })
      .sort(function (a, b) { return new Date(a.starts_at) - new Date(b.starts_at); })
      .forEach(function (x) { next[x.coach_id] = next[x.coach_id] || x; });
    var ids = Object.keys(next), line = document.getElementById('private-times');
    if (!ids.length) { document.getElementById('private-book').hidden = true; line.textContent = 'No private times are open online right now. Text or call Susie to set one up.'; }
    else line.innerHTML = 'Next open times: ' + ids.map(function (id) { var x = next[id];
      return '<a href="' + BOOK + '?slot=' + encodeURIComponent(x.program_id + '.' + x.coach_id + '.' + new Date(x.starts_at).getTime()) + '">' + esc(x.coach || 'Coach') + ', ' + dateOf(x.starts_at) + ', ' + timeOf(x.starts_at) + '</a>'; }).join(' ');
    line.hidden = false;
  }).catch(function () { /* the buttons are enough */ });

  // The season buttons, and the program links under fall and winter, glide to their spot: a slow start, a soft
  // landing, and longer for a longer way. It is done here because a browser with "reduce motion" on skips
  // the one in styles.css. Any scroll, touch or key press takes over at once.
  document.getElementById('main').addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'), el = a && document.getElementById(a.getAttribute('href').slice(1));
    if (!el || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    history.pushState(null, '', a.getAttribute('href'));   // first, so Back returns to where they were
    var from = scrollY, gap = parseFloat(getComputedStyle(el).scrollMarginTop) || 0, start = null, stop = false;
    var end = function () { return Math.min(el.getBoundingClientRect().top + scrollY - gap, document.documentElement.scrollHeight - innerHeight); };
    var ms = Math.min(1400, 650 + Math.abs(end() - from) * 0.14);
    var off = function () { stop = true; }, STOPS = ['wheel', 'touchstart', 'keydown', 'mousedown'];
    STOPS.forEach(function (n) { addEventListener(n, off, { passive: true }); });
    requestAnimationFrame(function step(now) {
      if (start === null) start = now;
      var t = Math.min(1, (now - start) / ms), k = t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
      if (!stop) scrollTo({ top: from + (end() - from) * k, behavior: 'instant' });
      if (t < 1 && !stop) return requestAnimationFrame(step);
      STOPS.forEach(function (n) { removeEventListener(n, off); });
      if (stop) return;
      el.tabIndex = -1; el.focus({ preventScroll: true });   // the keyboard carries on from here
    });
  });

  // A link such as /programs#gym lands before the 7-day list and the fonts change the page's height:
  // for the first few seconds, go there again each time, until the person moves around the page.
  var target = location.hash.length > 1 && document.getElementById(location.hash.slice(1)), moved = !target;
  var again = function () { if (!moved) target.scrollIntoView({ behavior: 'instant' }); };
  if (target && window.ResizeObserver) {
    var watch = new ResizeObserver(again); watch.observe(document.body);
    setTimeout(function () { again(); moved = true; watch.disconnect(); }, 3000);
  }
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (e) { addEventListener(e, function () { moved = true; }, { passive: true, once: true }); });
  ask('public_schedule', 365)
    .then(function (all) {
      // Still to come, with a spot open. Private lessons and private groups are never listed here.
      var list = all.filter(function (s) { return s.kind !== 'private' && !/private/i.test(s.name) && new Date(s.starts_at) > new Date() && (s.spots_left > 0 || s.goalie_spots_left > 0); });
      list.sort(function (a, b) { return new Date(a.starts_at) - new Date(b.starts_at) || a.name.localeCompare(b.name); });
      week(list, today); live(list);
    })
    .catch(function () { /* the page stands on its own */ });
})();
