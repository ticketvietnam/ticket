/* Lọc và sắp xếp kết quả chuyến bay ngay trên trang (không tải lại). */
(function () {
  'use strict';
  function init(root) {
    var list = root.querySelector('.tvn-fcs');
    var cards = [].slice.call(list.children);
    var chips = root.querySelector('.tvn-chips');
    var count = root.querySelector('[data-count]');
    var empty = root.querySelector('.tvn-empty.is-filter');
    var sort = root.querySelector('[data-sort]');
    chips.hidden = false;
    function active(f) {
      return [].slice.call(chips.querySelectorAll('[data-f="' + f + '"][aria-pressed="true"]')).map(function (b) { return b.dataset.v; });
    }
    function apply() {
      var gio = active('gio'), hang = active('hang'), thang = chips.querySelector('[data-f="thang"]').getAttribute('aria-pressed') === 'true';
      var n = 0;
      cards.forEach(function (c) {
        var ok = (!thang || c.dataset.thang === '1') &&
          (!gio.length || gio.indexOf(c.dataset.gio) > -1) &&
          (!hang.length || c.dataset.hang.split(' ').some(function (h) { return hang.indexOf(h) > -1; }));
        c.hidden = !ok; if (ok) n++;
      });
      count.textContent = n;
      empty.hidden = n > 0;
    }
    function reorder() {
      var k = sort.value;
      cards.slice().sort(function (a, b) { return (+a.dataset[k] - +b.dataset[k]) || (+a.dataset.i - +b.dataset.i); })
        .forEach(function (c) { list.appendChild(c); });
    }
    chips.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      apply();
    });
    sort.addEventListener('change', reorder);
    root.querySelector('[data-reset]').addEventListener('click', function () {
      [].forEach.call(chips.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', 'false'); });
      apply();
    });
  }
  function boot() { [].forEach.call(document.querySelectorAll('[data-tvn-results]'), init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
