/* hello: opening a card in place and choosing pieces from its index. The address keeps the place
   (#articles/gestalt), so Back works and any piece can be sent as a link. */
(function () {
  var root = document.documentElement, body = document.body;
  var doors = [].slice.call(document.querySelectorAll('.door'));
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var title = document.title;
  var row = document.querySelector('.doors'), intro = document.querySelector('.intro');
  var wide = window.matchMedia('(min-width: 861px)');
  var find = function (slug) { return doors.filter(function (d) { return d.dataset.kind === slug; })[0]; };
  var current = function () { return document.querySelector('.door.is-current'); };

  var OVER = { cv: { title: 'CV', page: 'cv/' }, 'yarn-self': { title: 'Yarn Self', page: 'yarn-self/' } };     // pages with no card of their own

  document.addEventListener('error', function (e) {       // a picture whose request was dropped gets two more tries
    var img = e.target, n = +(img.dataset && img.dataset.tries) || 0;
    if (img.tagName !== 'IMG' || n > 1) return;
    img.dataset.tries = n + 1;
    setTimeout(function () { img.src = img.getAttribute('src'); }, 400);
  }, true);

  function rows(door) { return [].slice.call(door.querySelectorAll('[data-id]')); }
  function read() {                                       // #articles, #articles/gestalt, #articles/gestalt/read, #cv
    var m = location.hash.slice(1).split('/'), d = find(m[0]);
    if (OVER[m[0]]) return { over: m[0] };
    return d ? { kind: m[0], id: m[1] || '', read: m[0] === 'articles' && m[2] === 'read' } : null;
  }
  /* Show one piece. With no id a wide screen starts on the piece marked data-start; a phone starts on the list. */
  function show(door, id) {
    if (door.dataset.kind === 'magazine') {
      var n = magazine.show(+id);
      door.dataset.at = n > 1 ? n : '';
      return;
    }
    var all = rows(door), pick = all.filter(function (li) { return li.dataset.id === id; })[0];
    if (pick && pick.hidden) filter(door, '');              // a link to a piece the chosen tag had put away
    if (!pick && wide.matches) {
      pick = door.querySelector('[data-start]');
      if (pick.hidden) pick = all.filter(function (li) { return !li.hidden; })[0];
    }
    door.dataset.at = pick ? pick.dataset.id : '';
    all.forEach(function (li) {
      var on = li === pick, video = li.querySelector('video');
      li.querySelector('.piece').hidden = !on;
      li.querySelector('.pick').setAttribute('aria-expanded', String(on));
      if (video && !on) video.pause();
      if (video && on && video.hasAttribute('data-loop') && !calm.matches) play(video);
    });
    return pick;
  }
  /* The tags over an index: one at a time, or All. */
  function filter(door, tag) {
    door.querySelectorAll('.filter [data-tag]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tag === tag)); });
    rows(door).forEach(function (li) { li.hidden = !!tag && (' ' + li.dataset.tags + ' ').indexOf(' ' + tag + ' ') < 0; });
    door.querySelectorAll('.group').forEach(function (h) {
      var n = h.nextElementSibling.querySelectorAll('[data-id]:not([hidden])').length;
      h.hidden = !n;
      h.querySelector('span').textContent = n;
    });
  }
  function chooseTag(door, tag) {
    var on = door.querySelector('.filter [aria-pressed="true"]').dataset.tag;
    filter(door, tag === on ? '' : tag);                   // a second press on a tag shows everything again
    var at = rows(door).filter(function (li) { return li.dataset.id === door.dataset.at; })[0];
    if (!at || at.hidden) { show(door, ''); place(door); }
    door.querySelector('.index').scrollTop = 0;
  }

  /* Reading: the page opens inside the Articles card, where the index was. On a phone it takes the whole screen. */
  var articles = find('articles'), shelf = articles.querySelector('.room'), sheet = null, own = articles.dataset.mood;
  function frame(page, title) {                            // a new frame each time, so Back never steps through old ones
    var f = document.createElement('iframe');
    f.src = page;
    f.title = title;
    f.addEventListener('load', function () { if (f.isConnected) f.contentWindow.focus(); });
    return f;
  }
  function openSheet(li) {
    if (sheet && sheet.dataset.of === li.dataset.id) return;
    closeSheet();
    var name = li.querySelector('h3').textContent;
    sheet = document.createElement('div');
    sheet.className = 'sheet';
    sheet.dataset.of = li.dataset.id;
    sheet.appendChild(frame(li.querySelector('.go').getAttribute('href'), name));
    shelf.appendChild(sheet);
    shelf.classList.add('is-reading');
    shelf.querySelector('.reading').textContent = name;
    if (!wide.matches) window.full.set(shelf, true);
  }
  function closeSheet() {
    if (!sheet) return;
    window.full.set(shelf, false);
    shelf.classList.remove('is-reading');
    sheet.remove();
    sheet = null;
  }
  shelf.querySelector('[data-full]').addEventListener('click', function () { window.full.set(shelf, !window.full.is(shelf)); });

  /* The CV and Yarn Self open over whatever you were looking at, and closing them brings you back to it. */
  var over = document.querySelector('.over'), under = '';
  function openOver(what) {
    if (over.dataset.of === what) return;
    var old = over.querySelector('iframe');
    if (old) old.remove();
    over.dataset.of = what;
    over.querySelector('h2').textContent = OVER[what].title;
    over.appendChild(frame(OVER[what].page, OVER[what].title));
    document.title = OVER[what].title + ' · ' + title;
    if (!over.open) over.showModal();
  }
  function closeOver() {
    if (!over.dataset.of) return;
    over.dataset.of = '';
    over.querySelector('iframe').remove();
    if (over.open) over.close();
  }
  function leaveOver() { closeOver(); address('pushState', under || location.pathname + location.search); move(read()); }
  over.addEventListener('cancel', function (e) { e.preventDefault(); leaveOver(); });
  over.querySelector('.close-btn').addEventListener('click', leaveOver);

  /* Every link to one of hello's own pages opens it here. Cmd or Ctrl still gives a new tab. */
  var home = new URL('.', location.href).pathname;
  window.hello = {
    go: function (url) {
      if (url.origin !== location.origin || url.pathname.indexOf(home) !== 0) return false;
      var at = url.pathname.slice(home.length).replace(/\/$/, ''), to;
      if (!at) to = url.hash || '';
      else if (OVER[at]) to = '#' + at;
      else if (/^articles\/[a-z0-9-]+$/.test(at)) to = '#' + at + '/read';
      else if (at === 'private-worlds') to = '#articles/private-worlds/read';
      else return false;
      flush();
      if (!over.dataset.of) under = location.hash;         // what the CV or Yarn Self will close back to
      address('pushState', to || location.pathname + location.search);
      arrive();
      return true;
    },
    escape: function () { if (over.open) leaveOver(); else close(); }
  };
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || /^mailto:/.test(a.href)) return;
    if (a.matches('.door-card, .name, .skip')) return;     // these have their own way of moving
    if (window.hello.go(new URL(a.href))) e.preventDefault();
  });

  function play(video) { var p = video.play(); if (p) p.catch(function () {}); }
  function clips(home) {                                  // the clip on the Worlds card moves only while the cards are showing
    document.querySelectorAll('[data-card]').forEach(function (v) { if (home && !calm.matches) play(v); else v.pause(); });
  }
  function fit() {                                        // the largest squares that let the whole wall show without scrolling
    var door = find('worlds'), index = door.querySelector('.index'), walls = [].slice.call(door.querySelectorAll('.wall'));
    index.style.removeProperty('--cell');
    if (!wide.matches || !door.classList.contains('is-current')) return;
    var width = walls[0].clientWidth - parseFloat(getComputedStyle(walls[0]).paddingLeft) - parseFloat(getComputedStyle(walls[0]).paddingRight), used = 12;
    [].forEach.call(index.children, function (el) { if (!el.matches('.wall')) used += el.offsetHeight + 12; });
    for (var cols = 6; cols < 24; cols++) {
      var cell = (width - 4 * (cols - 1)) / cols;
      var n = walls.reduce(function (sum, w) { return sum + Math.ceil(w.children.length / cols); }, 0);
      if (n * (cell + 4) + used <= index.clientHeight) break;
    }
    index.style.setProperty('--cell', Math.floor(cell) + 'px');
  }
  function lay(state) {                                   // put the page in the state the address asks for
    doors.forEach(function (d) {
      var on = !!state && d.dataset.kind === state.kind;
      d.classList.toggle('is-current', on);
      d.querySelector('.room').inert = !on;
      if (!on) d.querySelectorAll('.piece video').forEach(function (v) { v.pause(); });
    });
    body.classList.toggle('is-open', !!state);
    var d = state && find(state.kind);
    if (d) { show(d, state.id); if (state.kind === 'worlds') fit(); }
    var li = state && state.read && rows(d).filter(function (x) { return x.dataset.id === state.id; })[0];
    articles.setAttribute('data-mood', li ? 'reading' : own);          // an article is read on plain dark or white
    root.setAttribute('data-mood', d ? d.dataset.mood : 'default');
    if (li) openSheet(li); else closeSheet();
    clips(!state);
    document.title = d ? (li ? li.querySelector('h3').textContent : d.getAttribute('aria-label')) + ' · ' + title : title;
  }
  /* The widths move by themselves (f.css). Going to and from the opening also changes the height of the row, and
     that is done here: measure, change, then let the row travel from where it was. */
  function move(state, focus) {
    var was = body.classList.contains('is-open'), from = row.offsetHeight;
    row.getAnimations().concat(intro.getAnimations()).forEach(function (a) { a.cancel(); });
    if (!was) row.style.setProperty('--card-h', doors[0].offsetHeight + 'px');
    row.classList.toggle('from-home', !was && !!state);
    lay(state);
    window.scrollTo(0, 0);
    if (was !== !!state && wide.matches && !calm.matches) {
      var by = row.offsetHeight - from, how = { duration: 500, easing: 'cubic-bezier(.3, .1, .1, 1)' };
      if (state) row.animate([{ marginTop: by + 'px' }, { marginTop: 0 }], how);
      else {
        row.animate([{ height: from + 'px', marginTop: by + 'px' }, { height: from + by + 'px', marginTop: 0 }], how);
        intro.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], 600);   // once the row has moved clear of it
      }
    }
    if (focus) focus();
  }
  /* The address is a convenience: browsers refuse it when it changes too often (Safari throws), and that must never
     stop a click from working. While stepping through pieces it is written once, when the stepping pauses. */
  var due = null, timer = 0;
  function address(how, to) { try { history[how](null, '', to); } catch (e) {} }
  function flush() { clearTimeout(timer); if (due) address('replaceState', due); due = null; }

  function open(kind) {
    var id = find(kind).dataset.at || '';                 // come back to the piece you left
    flush();
    address('pushState', '#' + kind + (id ? '/' + id : ''));
    move({ kind: kind, id: id }, function () { find(kind).querySelector('h2').focus({ preventScroll: true }); });
  }
  function close() {
    var d = current();
    if (!d) return;
    var room = d.querySelector('.room'), back = d.dataset.at;
    if (window.full.is(room) && (wide.matches || !sheet)) {             // the first Close leaves the full screen
      if (d.dataset.kind === 'magazine') magazine.setFull(false); else window.full.set(room, false);
      return;
    }
    if (sheet) {                                                       // the next one leaves the article, for the list it came from
      flush();
      address('pushState', '#articles/' + back);
      lay(read());
      return rows(d).filter(function (li) { return li.dataset.id === back; })[0].querySelector('.go').focus({ preventScroll: true });
    }
    flush();
    address('pushState', location.pathname);
    move(null, function () { d.querySelector('.door-card').focus({ preventScroll: true }); });
  }
  function place(door) {                                  // the address follows what is showing, once the stepping pauses
    due = '#' + door.dataset.kind + (door.dataset.at ? '/' + door.dataset.at : '');
    clearTimeout(timer);
    timer = setTimeout(flush, 250);
  }
  function choose(door, li) {
    var again = !wide.matches && li.dataset.id === door.dataset.at;   // on a phone a second tap folds it away
    show(door, again ? '' : li.dataset.id);
    place(door);
    if (!wide.matches && !again) {
      var pick = li.querySelector('.pick'), top = pick.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight * .4) pick.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
    }
  }

  doors.forEach(function (door) {
    door.querySelector('.door-card').addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      open(door.dataset.kind);
    });
    door.querySelector('.door-bar').addEventListener('click', function () { open(door.dataset.kind); });
    door.querySelector('.close-btn').addEventListener('click', close);
    rows(door).forEach(function (li) { li.querySelector('.pick').addEventListener('click', function () { choose(door, li); }); });
  });
  /* One of the Worlds as large as the screen allows. Previous and Next walk the pictures of the wall, and the wall
     behind keeps step, so closing it leaves you at the piece you were looking at. */
  var large = document.querySelector('.large'), sight = large.querySelector('img'), worlds = find('worlds');
  var stills = rows(worlds).filter(function (li) { return li.querySelector('[data-large]'); });
  function enlarge(li) {
    var small = li.querySelector('.piece-pic img'), big = li.querySelector('[data-large]').dataset.large;
    var words = large.querySelector('p'), kind = document.createElement('span');
    show(worlds, li.dataset.id);
    place(worlds);
    sight.dataset.tries = 0;
    sight.alt = small.alt;
    sight.src = small.complete && small.currentSrc || small.getAttribute('src');      // something to look at while the large one loads
    var full = new Image();
    full.onload = function () { if (worlds.dataset.at === li.dataset.id) sight.src = big; };
    full.src = big;
    words.textContent = li.querySelector('h3').textContent;
    kind.textContent = li.querySelector('.piece-kind').textContent;
    words.appendChild(kind);
    if (!large.open) large.showModal();
  }
  function step(by) {
    var at = stills.findIndex(function (li) { return li.dataset.id === worlds.dataset.at; });
    enlarge(stills[(at + by + stills.length) % stills.length]);
  }
  stills.forEach(function (li) {
    var img = li.querySelector('.piece-pic img');
    img.setAttribute('data-zoom', '');
    [img, li.querySelector('[data-large]')].forEach(function (el) { el.addEventListener('click', function () { enlarge(li); }); });
  });
  large.querySelectorAll('[data-by]').forEach(function (b) { b.addEventListener('click', function () { step(+b.dataset.by); }); });
  [sight, large.querySelector('[data-shut]')].forEach(function (el) { el.addEventListener('click', function () { large.close(); }); });
  large.addEventListener('close', function () {
    var li = stills.filter(function (x) { return x.dataset.id === worlds.dataset.at; })[0], pick = li && li.querySelector('.pick');
    if (!pick) return;
    pick.focus({ preventScroll: true });
    pick.scrollIntoView({ block: 'nearest' });
  });

  doors.forEach(function (door) {
    door.querySelectorAll('[data-tag]').forEach(function (b) { b.addEventListener('click', function () { chooseTag(door, b.dataset.tag); }); });
  });
  magazine.onTurn(function (n) { var d = find('magazine'); d.dataset.at = n > 1 ? n : ''; place(d); });

  document.querySelector('.name').addEventListener('click', function (e) {
    if (!current() || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    window.hello.go(new URL('.', location.href));
  });
  document.addEventListener('keydown', function (e) {     // the arrows walk through the index, Escape closes the card
    var d = current(), by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.contact:popover-open')) return;
    if (over.open) return;
    if (large.open) { if (by) { e.preventDefault(); step(by); } return; }       // Escape closes the large picture by itself
    if (e.key === 'Escape') return close();
    if (sheet) return;                                     // the article has the keys
    if (d.dataset.kind === 'magazine') {                   // up and down are left to scrolling a page that is zoomed
      if (by && !(magazine.zoomed() && /Up|Down/.test(e.key))) { e.preventDefault(); magazine.turn(by); }
      return;
    }
    if (!by || !wide.matches || e.target.tagName === 'VIDEO') return;
    e.preventDefault();
    var all = rows(d).filter(function (li) { return !li.hidden; }), at = all.findIndex(function (li) { return li.dataset.id === d.dataset.at; });
    var li = all[(at + by + all.length) % all.length], pick = li.querySelector('.pick');
    choose(d, li);
    pick.focus({ preventScroll: true });
    pick.scrollIntoView({ block: 'nearest' });
  });
  document.addEventListener('click', function (e) { if (e.target.closest('a')) flush(); }, true);      // so Back returns to this piece
  function arrive() {                                     // show what the address now says
    clearTimeout(timer);
    due = null;
    if (large.open) large.close();
    var to = read();
    if (to && to.over) return openOver(to.over);
    under = location.hash;
    closeOver();
    if (!to || to.kind !== 'magazine') magazine.setFull(false);
    move(to);
  }
  window.addEventListener('popstate', arrive);
  window.addEventListener('resize', function () { var d = current(); if (d) { if (wide.matches && !d.dataset.at) show(d, ''); fit(); } if (sheet && !wide.matches) window.full.set(shelf, true); });
  window.addEventListener('load', function () {           // once the page is up, fetch what each card opens on
    new Image().src = 'worlds.jpg?v=9c431c14';
    document.querySelectorAll('[data-start] img').forEach(function (img) { img.loading = 'eager'; });
  });
  /* The opening always fits the screen (David: "everything was supposed to fit"). The pictures get exactly the height that the
     words around them leave free. The numbers for --rest in f.css are only the starting point until this has run. */
  var head = document.querySelector('.head'), about = document.querySelector('.about'), now = document.querySelector('.now');
  function px(el, name) { return parseFloat(getComputedStyle(el)[name]) || 0; }
  function words(card) {                                  // a card's height without its picture
    var line = card.querySelector('.door-line'), range = document.createRange(), h = px(card, 'borderTopWidth');
    range.selectNodeContents(line);
    if (line.offsetHeight) h += range.getClientRects().length * px(line, 'lineHeight') + px(line, 'paddingBottom');
    return h + card.querySelector('.door-title').offsetHeight + card.querySelector('.door-count').offsetHeight;
  }
  function measure() {
    if (!wide.matches || body.classList.contains('is-open')) return;
    var cards = [].map.call(document.querySelectorAll('.door-card'), words);
    root.style.setProperty('--rest', Math.ceil(head.offsetHeight + px(intro, 'paddingTop') + px(intro, 'paddingBottom') +
      Math.max(about.offsetHeight, now.offsetHeight) + Math.max.apply(null, cards) + px(row.parentNode, 'paddingBottom')) + 'px');
  }
  window.addEventListener('resize', measure);
  if (document.fonts) document.fonts.ready.then(measure);
  if (window.ResizeObserver) [head, intro, about, now].forEach(function (el) { new ResizeObserver(measure).observe(el); });
  measure();
  var first = read();
  lay(first && !first.over ? first : null);
  if (first && first.over) openOver(first.over); else under = location.hash;
})();
