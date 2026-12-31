/* A card's room laid over the whole window, and back. The room keeps its place in the page (it becomes a popover), so
   whatever it is showing carries on. Used by the Magazine and by an article being read. */
window.full = {
  is: function (room) { return room.classList.contains('is-full'); },
  set: function (room, on) {
    if (on === this.is(room)) return false;
    if (on) { room.setAttribute('popover', 'manual'); room.classList.add('is-full'); room.showPopover(); }
    else { room.hidePopover(); room.classList.remove('is-full'); room.removeAttribute('popover'); }
    room.querySelector('[data-full]').textContent = on ? 'Exit full screen' : 'View full screen';
    return true;
  }
};
