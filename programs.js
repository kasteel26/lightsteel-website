// The Programs page. Reads the same public schedule as the booking page
// (my.lightsteelhockey.com/book.html), so the two always match: add, change or
// cancel something in Forge and it changes here by itself. Nothing to edit here
// when programs change. The key below is the public one the booking page uses.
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
  var FEATURED = 6;   // how many go in "Starting soon"
  var GROUPS = [
    { id: 'on-ice', title: 'On the ice', test: function (p) { return p.kind !== 'camp' && p.kind !== 'private' && p.space === 'ice'; } },
    { id: 'shooting', title: 'Shooting & Skills', more: ['/shooting-and-skills', 'About the shooting lab'], test: function (p) { return p.kind !== 'camp' && p.kind !== 'private' && p.space === 'synthetic_ice'; } },
    { id: 'gym', title: 'Speed & Strength', more: ['/speed-and-strength', 'About speed and strength'], test: function (p) { return p.kind !== 'camp' && p.kind !== 'private' && p.space === 'gym'; } },
    { id: 'camps', title: 'Camps', more: ['/camps', 'About our camps'], test: function (p) { return p.kind === 'camp'; } },
    { id: 'private', title: 'Private lessons', test: function (p) { return p.kind === 'private'; } },
    { id: 'more', title: 'More', test: function () { return true; } }
  ];
  var PLACES = { gym: 'Lightsteel Gym', synthetic_ice: 'Synthetic ice', ice: 'Ice' };

  var root = document.getElementById('programs');
  var soonBox = document.getElementById('soon');
  var yearSel = document.getElementById('year');
  var programs = [];
  var coming = [];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function day(ts, o) { return new Date(ts).toLocaleDateString('en-CA', Object.assign({ timeZone: TZ }, o)).replace(/\./g, ''); }
  function dateOf(ts) { return day(ts, { weekday: 'short', month: 'short', day: 'numeric' }); }
  function timeOf(ts) { return new Date(ts).toLocaleTimeString('en-CA', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).replace(/\./g, '').toLowerCase(); }
  function money(c) { return c ? (c % 100 ? '$' + (c / 100).toFixed(2) : '$' + c / 100) : 'Free'; }
  function key(ts) { return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }); }
  function plus(k, n) { return new Date(new Date(k + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10); }
  function open(s) { return s.spots_left > 0 || s.goalie_spots_left > 0; }
  function link(s) { return s.slot_key ? BOOK + '?slot=' + encodeURIComponent(s.slot_key) : BOOK + '?s=' + s.session_id + '&p=' + s.program_id; }
  function born(p) {
    var a = p.min_birth_year, b = p.max_birth_year;
    return a && b ? (a === b ? 'Born ' + a : 'Born ' + a + '–' + b) : a ? 'Born ' + a + ' or later' : b ? 'Born ' + b + ' or earlier' : '';
  }

  function rpc(name, body) {
    return fetch(API + name, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  // One entry per program, soonest first, with its dates still to come.
  function group(sessions) {
    var now = Date.now(), by = {}, out = [];
    sessions.forEach(function (s) {
      // Same rule as the booking page: a private group booked by its own link is never listed.
      if (s.kind === 'private' && !s.slot_key && !s.private_sizes) return;
      if (new Date(s.starts_at).getTime() <= now) return;
      var p = by[s.program_id];
      if (!p) { p = by[s.program_id] = Object.assign({}, s, { dates: [] }); out.push(p); }
      p.dates.push(s);
    });
    out.forEach(function (p) {
      p.dates.sort(function (a, b) { return new Date(a.starts_at) - new Date(b.starts_at); });
      p.next = p.dates[0];
      p.bookable = p.dates.filter(open)[0] || null;
    });
    return out.sort(function (a, b) { return new Date(a.next.starts_at) - new Date(b.next.starts_at) || a.name.localeCompare(b.name); });
  }

  // "Mon 4:00 pm, Thu 6:00 pm". Nothing when the times jump around.
  function pattern(p) {
    var seen = {}, list = [];
    p.dates.forEach(function (s) { var t = day(s.starts_at, { weekday: 'short' }) + ' ' + timeOf(s.starts_at); if (!seen[t]) { seen[t] = 1; list.push(t); } });
    return p.dates.length > 1 && list.length <= 3 && list.length < p.dates.length ? list.join(', ') : '';
  }
  // The same prices, by the same rules, as the booking page.
  function price(p) {
    var s = p.next;
    var rate = s.program_cents != null && s.program_total ? Math.round(s.program_cents / s.program_total) : null;
    if (s.private_sizes && s.private_sizes.length) {
      var low = Math.min.apply(null, s.private_sizes.map(function (z) { return z.cents; }));
      return '<b>' + money(s.drop_in_cents) + '</b>' + (low < s.drop_in_cents ? ' or from ' + money(low) + ' each in a group' : '');
    }
    var whole = rate != null && (s.kind !== 'class' || s.program_left >= 3 || s.program_left >= s.program_total);
    if (s.drop_in_cents != null) {
      return '<b>' + money(s.drop_in_cents) + '</b>' + (s.drop_in_cents ? ' a session' : '')
        + (whole && s.program_left > 1 ? ' or <b>' + money(rate * s.program_left) + '</b> for all ' + s.program_left : '');
    }
    return rate != null ? '<b>' + money(rate * s.program_left) + '</b> for ' + s.program_left + ' session' + (s.program_left === 1 ? '' : 's') : '';
  }
  function spots(p) {
    var s = p.bookable;
    if (!s) return '<span class="pg-tag full">Full</span>';
    if (s.private_sizes) return '';
    if (s !== p.next) return '<span class="pg-tag">Next open spot ' + dateOf(s.starts_at) + '</span>';
    if (!s.spots_left) return '<span class="pg-tag">Goalie spots only</span>';
    return s.spots_left <= 3 ? '<span class="pg-tag low">' + s.spots_left + ' spot' + (s.spots_left === 1 ? '' : 's') + ' left</span>' : '';
  }
  function button(p) {
    return p.bookable ? '<a class="btn btn-sm" href="' + esc(link(p.bookable)) + '" aria-label="Book ' + esc(p.name) + '">Book</a>' : '';
  }
  function when(p) {
    var started = p.program_left < p.program_total;
    return (p.dates.length === 1 && p.program_left <= 1 ? '' : started ? 'Next: ' : 'Starts ') + dateOf(p.next.starts_at) + ', ' + timeOf(p.next.starts_at);
  }
  function meta(p) { return [born(p), p.level, PLACES[p.space]].filter(Boolean).map(esc).join(' · '); }

  function featured(p) {
    return '<article class="card pg-card"><p class="pg-when">' + when(p) + '</p><h3>' + esc(p.name) + '</h3><p>' + meta(p) + '</p>'
      + (p.description ? '<p>' + esc(p.description) + '</p>' : '') + '<p class="pg-price">' + price(p) + '</p><div class="pg-foot">' + button(p) + spots(p) + '</div></article>';
  }
  function row(p) {
    var pat = pattern(p), later = Math.max(0, p.program_left - p.dates.length);
    var dates = p.dates.length < 2 ? '' : '<details class="pg-dates"><summary>See all dates</summary><ul>' + p.dates.map(function (s) {
      var t = dateOf(s.starts_at) + ', ' + timeOf(s.starts_at);
      return '<li>' + (open(s) ? '<a href="' + esc(link(s)) + '">' + t + '</a>' : '<span>' + t + ' (full)</span>') + '</li>';
    }).join('') + '</ul>' + (later && !p.slot_key ? '<p>Plus ' + later + ' more after that.</p>' : '') + '</details>';
    return '<article class="pg-row" id="p-' + p.program_id + '"><div class="pg-info"><h3>' + esc(p.name) + '</h3>'
      + '<p>' + meta(p) + '</p><p class="pg-when">' + when(p) + (pat ? '<span> · ' + pat + '</span>' : '') + '</p>'
      + (p.description ? '<p>' + esc(p.description) + '</p>' : '') + dates + '</div>'
      + '<div class="pg-act"><p class="pg-price">' + price(p) + '</p><div class="pg-foot">' + spots(p) + button(p) + '</div></div></article>';
  }
  function comingRow(p) {
    var opens = p.opens_on && p.opens_on > key(Date.now()) ? 'Booking opens ' + dateOf(p.opens_on + 'T20:00:00Z') : 'Dates and times are being set';
    return '<article class="pg-row"><div class="pg-info"><h3>' + esc(p.name) + '</h3><p>' + meta(p) + '</p><p class="pg-when">' + opens + '</p></div>'
      + '<div class="pg-act"><a class="btn btn-sm" href="' + BOOK + '">I\'m interested</a></div></article>';
  }

  function draw() {
    var y = +yearSel.value;
    var fits = function (p) { return !y || ((!p.min_birth_year || y >= p.min_birth_year) && (!p.max_birth_year || y <= p.max_birth_year)); };
    var list = programs.filter(fits), soon = list.filter(function (p) { return p.bookable; }).slice(0, FEATURED);
    soonBox.innerHTML = soon.length ? '<div class="grid pg-soon">' + soon.map(featured).join('') + '</div>' : '<p>Nothing open for this age right now. <a href="/book">See the full schedule</a> or call <a href="tel:+16047625312">604-762-5312</a>.</p>';
    var left = list.slice(), html = '';
    GROUPS.forEach(function (g) {
      var mine = left.filter(g.test); left = left.filter(function (p) { return mine.indexOf(p) < 0; });
      if (!mine.length) return;
      html += '<section class="pg-group" id="' + g.id + '"><div class="pg-head"><h2>' + esc(g.title) + '</h2>'
        + (g.more ? '<a class="arrow-link" href="' + g.more[0] + '">' + g.more[1] + '</a>' : '') + '</div>' + mine.map(row).join('') + '</section>';
    });
    var next = coming.filter(fits);
    if (next.length) html += '<section class="pg-group" id="coming"><div class="pg-head"><h2>Coming soon</h2></div>' + next.map(comingRow).join('') + '</section>';
    root.innerHTML = html || '<p>No programs listed for this age right now.</p>';
  }

  // Ages, worked out the way the booking page does (the season turns over in May).
  (function () {
    var d = new Date(), season = d.getMonth() >= 4 ? d.getFullYear() : d.getFullYear() - 1;
    var name = function (a) { return a <= 6 ? 'U7' : a <= 8 ? 'U9' : a <= 10 ? 'U11' : a <= 12 ? 'U13' : a <= 14 ? 'U15' : 'U18'; };
    for (var i = 0; i < 13; i++) { var y = season - 5 - i; yearSel.add(new Option(name(season - y) + ' · born ' + y, y)); }
    yearSel.add(new Option('Adult', season - 25));
  })();
  yearSel.addEventListener('change', draw);

  var today = key(Date.now());
  Promise.all([
    rpc('public_schedule', { p_from: today, p_to: plus(today, 365) }),
    rpc('public_slots', { p_from: today, p_to: plus(today, 62) }).catch(function () { return []; }),
    rpc('public_coming').catch(function () { return []; })
  ]).then(function (r) {
    var slots = (r[1] || []).map(function (x) { return Object.assign({}, x, { slot_key: x.program_id + '.' + x.coach_id + '.' + new Date(x.starts_at).getTime() }); });
    programs = group((r[0] || []).concat(slots)); coming = r[2] || [];
    if (!programs.length && !coming.length) throw new Error('empty');
    document.getElementById('pick').hidden = false;
    draw();
    // A link such as /programs#gym: the section didn't exist until now.
    var at = location.hash && document.getElementById(location.hash.slice(1)); if (at) at.scrollIntoView();
  }).catch(function () {
    soonBox.innerHTML = '<p>The list didn\'t load. <a href="/book">See the schedule and book</a>, or call <a href="tel:+16047625312">604-762-5312</a>.</p>';
    root.innerHTML = ''; document.getElementById('all').hidden = true;
  });
})();
