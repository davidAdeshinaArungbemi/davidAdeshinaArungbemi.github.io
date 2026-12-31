/* Private Worlds: shows one chapter at a time and remembers the last one opened, on this device only. Moving between
   chapters does not add to the browser's history, so Back always leaves the book. */
(function () {
  var parts = [].slice.call(document.querySelectorAll('#contents, .chapter')), bar = document.querySelector('.book-bar');
  var next = document.querySelector('.next a'), start = document.querySelector('.start'), KEY = 'private-worlds-at', at = 0;
  function name(i) {
    var n = parts[i].querySelector('.num'), t = parts[i].querySelector('h2').textContent;
    return (n && n.textContent !== '❦' ? n.textContent + '  ' : '') + t;
  }
  function saved() { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } }
  function show(i, focus) {
    at = Math.max(0, Math.min(parts.length - 1, i));
    parts.forEach(function (p, k) { p.hidden = k !== at; });
    document.body.classList.toggle('at-contents', !at);
    if (at) {
      try { localStorage.setItem(KEY, at); } catch (e) {}
      bar.querySelector('p').textContent = name(at);
      bar.querySelector('[data-by="1"]').disabled = at === parts.length - 1;
    } else {
      var s = saved();
      start.textContent = s > 1 ? 'Continue reading' : 'Start reading';
      start.hash = parts[s > 1 && s < parts.length ? s : 2].id;
      document.querySelectorAll('.contents a').forEach(function (a) { if (s > 1 && a.hash === '#' + parts[s].id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }
    next.textContent = at === parts.length - 1 ? 'Contents' : at ? name(at + 1) : '';
    next.hash = at === parts.length - 1 ? 'contents' : parts[at + 1].id;
    window.scrollTo(0, 0);
    if (focus) parts[at].querySelector('h1, h2').focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('main a[href^="#"], .book-bar button');
    if (!a) return;
    e.preventDefault();
    if (a.dataset.by) return show(at + +a.dataset.by, true);
    var id = a.dataset.open || a.hash.slice(1);
    show(parts.findIndex(function (p) { return p.id === id; }), true);
  });
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !at) return;
    if (e.key === 'ArrowRight' && at < parts.length - 1) show(at + 1, true);
    if (e.key === 'ArrowLeft') show(at - 1, true);
  });
  show(0);
})();
