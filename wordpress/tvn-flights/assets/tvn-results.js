/* Lọc và sắp xếp kết quả chuyến bay ngay trên trang (không tải lại). Không JS: đủ chuyến, rẻ nhất trước. */
(function () {
  'use strict';
  function init(root) {
    var list = root.querySelector('.tvn-fcs');
    var cards = [].slice.call(list.children);
    var panel = root.querySelector('[data-filters]');
    var toggle = root.querySelector('.tvn-filt-tg');
    var fcount = root.querySelector('[data-fcount]');
    var count = root.querySelector('[data-count]');
    var empty = root.querySelector('.tvn-empty.is-filter');
    var sorts = root.querySelector('[data-sorts]');
    var wide = window.matchMedia('(min-width: 1024px)');
    panel.hidden = false; sorts.hidden = false; toggle.hidden = false;
    function layout() {
      // Máy tính: bộ lọc luôn hiện ở cột trái. Di động: thu gọn sau nút "Bộ lọc".
      if (wide.matches) { panel.classList.remove('is-closed'); toggle.setAttribute('aria-expanded', 'true'); }
      else if (toggle.getAttribute('aria-expanded') !== 'true') panel.classList.add('is-closed');
    }
    function on(f) { return [].slice.call(panel.querySelectorAll('[data-f="' + f + '"][aria-pressed="true"]')); }
    function vals(f) { return on(f).map(function (b) { return b.dataset.v; }); }
    function apply() {
      var gio = vals('gio'), hang = vals('hang'), thang = on('thang').length > 0, kg = on('kg').length > 0;
      var n = 0;
      cards.forEach(function (c) {
        var ok = (!thang || c.dataset.thang === '1') && (!kg || c.dataset.kg === '1') &&
          (!gio.length || gio.indexOf(c.dataset.gio) > -1) &&
          (!hang.length || c.dataset.hang.split(' ').some(function (h) { return hang.indexOf(h) > -1; }));
        c.hidden = !ok; if (ok) n++;
      });
      var active = panel.querySelectorAll('[aria-pressed="true"]').length;
      fcount.textContent = active ? '(' + active + ')' : '';
      count.textContent = n;
      empty.hidden = n > 0;
    }
    function reorder(k) {
      cards.slice().sort(function (a, b) { return (+a.dataset[k] - +b.dataset[k]) || (+a.dataset.i - +b.dataset.i); })
        .forEach(function (c) { list.appendChild(c); });
    }
    panel.addEventListener('click', function (e) {
      var b = e.target.closest('[data-f]'); if (!b) return;
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      apply();
    });
    sorts.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sort-v]'); if (!b) return;
      [].forEach.call(sorts.children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      reorder(b.dataset.sortV);
    });
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.classList.toggle('is-closed', !open);
    });
    [].forEach.call(root.querySelectorAll('[data-reset]'), function (r) {
      r.addEventListener('click', function () {
        [].forEach.call(panel.querySelectorAll('[data-f]'), function (b) { b.setAttribute('aria-pressed', 'false'); });
        apply();
      });
    });
    if (wide.addEventListener) wide.addEventListener('change', layout);
    layout();
  }
  function boot() { [].forEach.call(document.querySelectorAll('[data-tvn-results]'), init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
