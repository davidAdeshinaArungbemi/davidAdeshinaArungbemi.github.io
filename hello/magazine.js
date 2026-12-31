/* The Magazine: the site itself shows the pages, two at a time where there is room, one at a time on a phone.
   Every page is a picture under a clear layer, so there is no text to select and nothing to drag away; the layer
   carries the page's links. f.js says which page to show and keeps the address; this file only draws. */
window.magazine = (function () {
  var room = document.querySelector('.reader'), view = room.querySelector('.view'), spread = view.querySelector('.spread');
  var pages = JSON.parse(room.querySelector('script').textContent), last = pages.length;
  var count = room.querySelector('.count'), zoomer = room.querySelector('[data-zoomer]');
  var at = 0, zoom = 1, shown = '', turned = function () {};

  function two() { return view.clientWidth > view.clientHeight * 1.15; }
  function sides(n) {                                      // the cover stands alone, then 2 and 3, 4 and 5, and so on
    if (!two() || n === 1) return [n];
    var left = n % 2 ? n - 1 : n;
    return left < last ? [left, left + 1] : [left];
  }
  function file(n, big) { return 'magazine/' + (n < 10 ? '0' : '') + n + (big ? '-large' : '') + '.webp'; }
  function fetchAhead(n) { if (n > 0 && n <= last) new Image().src = file(n); }

  function leaf(n) {
    var el = document.createElement('div'), img = document.createElement('img'), glass = document.createElement('div');
    el.className = 'leaf';
    img.src = file(n);
    img.alt = 'Page ' + n + ': ' + pages[n - 1].title;
    img.draggable = false;
    glass.className = 'glass';
    pages[n - 1].links.forEach(function (l) {
      var a = document.createElement('a');
      a.href = l[0];
      a.setAttribute('aria-label', l[5]);
      a.title = l[5];
      a.draggable = false;
      a.style.cssText = 'left:' + l[1] + '%;top:' + l[2] + '%;width:' + l[3] + '%;height:' + l[4] + '%';
      glass.appendChild(a);
    });
    el.append(img, glass);
    return el;
  }
  function sharpen() {                                     // the large copy, once a page is drawn wider than the small one is
    var px = spread.clientHeight * .7067 * (window.devicePixelRatio || 1);
    if (px < 1150) return;
    spread.querySelectorAll('img').forEach(function (img, k) {
      var src = file(sides(at)[k], true), big = new Image();
      if (img.getAttribute('src') === src) return;
      big.onload = function () { if (img.isConnected) img.src = src; };
      big.src = src;
    });
  }
  function show(n) {
    at = Math.min(last, Math.max(1, n || 1));
    var now = sides(at), key = now.join();
    if (key !== shown) {
      shown = key;
      spread.replaceChildren.apply(spread, now.map(leaf));
      spread.style.setProperty('--n', now.length);
      setZoom(1);
      fetchAhead(now[0] - 1); fetchAhead(now[0] - 2);
      fetchAhead(now[now.length - 1] + 1); fetchAhead(now[now.length - 1] + 2);
    }
    count.textContent = now.join('–') + ' of ' + last;
    room.querySelector('[data-turn="-1"]').disabled = now[0] === 1;
    room.querySelector('[data-turn="1"]').disabled = now[now.length - 1] === last;
    sharpen();
    return at;
  }
  function turn(by) {
    var now = sides(at), to = by > 0 ? now[now.length - 1] + 1 : now[0] - 1;
    if (to < 1 || to > last) return;
    if (by < 0 && two() && to > 1) to -= 1;                // land on the left page of the pair
    turned(show(to));
  }

  /* zoom: a press on the page makes it large enough to read, keeping the place that was pressed under the pointer */
  function setZoom(z, x, y) {
    var box = view.getBoundingClientRect(), was = spread.getBoundingClientRect();
    var fx = x === undefined ? (sides(at).length > 1 ? .25 : 0) : (x - was.left) / was.width,       // the button starts on the left page
        fy = y === undefined ? 0 : (y - was.top) / was.height;
    zoom = z;
    spread.style.setProperty('--z', z);
    view.classList.toggle('is-zoomed', z > 1);
    zoomer.textContent = z > 1 ? 'Zoom out' : 'Zoom in';
    if (z > 1) {
      var is = spread.getBoundingClientRect();
      view.scrollLeft += is.left + fx * is.width - (x === undefined ? box.left + box.width / 2 : x);
      view.scrollTop += is.top + fy * is.height - (y === undefined ? box.top : y);
    }
    sharpen();
  }
  function zoomAt(x, y) {
    if (zoom > 1) return setZoom(1);
    var wide = spread.getBoundingClientRect().height * .7067;
    setZoom(Math.min(3.2, Math.max(1.6, 1000 / wide)), x, y);
  }
  var drag = null, moved = false;
  view.addEventListener('pointerdown', function (e) {
    moved = false;
    drag = e.button ? null : { x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop, touch: e.pointerType === 'touch' };
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 6) moved = true;
    if (moved && zoom > 1 && !drag.touch) { view.scrollLeft = drag.left - (e.clientX - drag.x); view.scrollTop = drag.top - (e.clientY - drag.y); }
  });
  window.addEventListener('pointerup', function (e) {
    var d = drag; drag = null;
    if (!d || !d.touch || zoom > 1) return;
    var dx = e.clientX - d.x, dy = e.clientY - d.y;        // a swipe turns the page
    if (Math.abs(dx) > 45 && Math.abs(dx) > 1.6 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
  });
  window.addEventListener('pointercancel', function () { drag = null; });
  view.addEventListener('click', function (e) {
    if (moved) { e.preventDefault(); moved = false; return; }                // the end of a drag, not a press
    if (!e.target.closest('a') && e.target.closest('.leaf')) zoomAt(e.clientX, e.clientY);
  }, true);

  function setFull(on) { if (window.full.set(room, on)) { shown = ''; show(at); } }

  room.querySelectorAll('[data-turn]').forEach(function (b) { b.addEventListener('click', function () { turn(+b.dataset.turn); }); });
  room.querySelector('[data-contents]').addEventListener('click', function () { turned(show(2)); });
  zoomer.addEventListener('click', function () { zoomAt(); });
  room.querySelector('[data-full]').addEventListener('click', function () { setFull(!window.full.is(room)); });
  new ResizeObserver(function () { if (at) { if (sides(at).join() !== shown) show(at); else sharpen(); } }).observe(view);

  return { show: show, turn: turn, setFull: setFull, onTurn: function (f) { turned = f; }, zoomed: function () { return zoom > 1; } };
})();
