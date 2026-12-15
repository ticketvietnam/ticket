/* Ô tìm chuyến kiểu ứng dụng (TicketVietnam). Nâng cấp biểu mẫu gốc; tắt JS thì biểu mẫu gốc vẫn chạy. */
(function () {
  'use strict';
  var DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  var MONTH = function (m) { return 'Tháng ' + (m + 1); };
  var mq = window.matchMedia('(max-width: 767px)');

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function fold(s) { return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parse(s) { if (!s) return null; var p = s.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function nice(s) { var d = parse(s); return d ? DOW[d.getDay()] + ', ' + d.getDate() + ' thg ' + (d.getMonth() + 1) : ''; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function Panel(form) {
    var open = null;
    var wrap = el('div', 'tvn-sx-pop');
    wrap.setAttribute('role', 'dialog');
    wrap.hidden = true;
    var head = el('div', 'tvn-sx-pop-h');
    var title = el('strong');
    var close = el('button', 'tvn-sx-x', '<span aria-hidden="true">×</span>');
    close.type = 'button'; close.setAttribute('aria-label', 'Đóng');
    head.appendChild(title); head.appendChild(close);
    var body = el('div', 'tvn-sx-pop-b');
    wrap.appendChild(head); wrap.appendChild(body);
    document.body.appendChild(wrap);

    function place(anchor) {
      if (mq.matches) { wrap.classList.add('is-sheet'); wrap.style.cssText = ''; return; }
      wrap.classList.remove('is-sheet');
      var r = anchor.getBoundingClientRect();
      var w = Math.min(wrap.offsetWidth || 360, window.innerWidth - 24);
      var left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
      wrap.style.left = (left + window.scrollX) + 'px';
      wrap.style.top = (r.bottom + window.scrollY + 8) + 'px';
    }
    function hide() {
      if (!open) return;
      wrap.hidden = true; document.documentElement.classList.remove('tvn-sx-lock');
      var a = open.anchor; var cb = open.onClose; open = null;
      if (cb) cb();
      if (a) a.setAttribute('aria-expanded', 'false');
    }
    close.addEventListener('click', function () { hide(); if (lastAnchor) lastAnchor.focus(); });
    var lastAnchor = null;
    document.addEventListener('mousedown', function (e) { if (open && !wrap.contains(e.target) && !open.anchor.contains(e.target)) hide(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) { var a = open.anchor; hide(); a.focus(); } });
    window.addEventListener('resize', function () { if (open) place(open.anchor); });
    return {
      show: function (anchor, label, cls, render, onClose) {
        if (open && open.anchor === anchor) { hide(); return; }
        hide();
        lastAnchor = anchor;
        title.textContent = label;
        wrap.className = 'tvn-sx-pop ' + cls;
        body.innerHTML = '';
        render(body);
        wrap.hidden = false;
        place(anchor);
        if (mq.matches) document.documentElement.classList.add('tvn-sx-lock');
        anchor.setAttribute('aria-expanded', 'true');
        open = { anchor: anchor, onClose: onClose };
      },
      hide: hide,
      reposition: function () { if (open) place(open.anchor); }
    };
  }

  function enhance(form) {
    var data = JSON.parse(form.querySelector('.tvn-sx-data').textContent);
    var byCode = {}; data.airports.forEach(function (a) { byCode[a.c] = a; });
    var panel = Panel(form);
    var f = form.elements;
    form.classList.add('is-enh');

    /* ----- Loại hành trình ----- */
    function isRound() { return form.querySelector('input[name="loai"][value="2"]').checked; }
    function syncTrip() {
      form.classList.toggle('is-round', isRound());
      if (!isRound()) f.ve.value = '';
      paintDates();
    }
    [].forEach.call(form.querySelectorAll('input[name="loai"]'), function (r) { r.addEventListener('change', syncTrip); });

    /* ----- Sân bay ----- */
    function fieldBtn(wrapper, cls) {
      var b = el('button', 'tvn-sx-btn ' + (cls || ''));
      b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
      wrapper.appendChild(b);
      return b;
    }
    function paintAirport(name) {
      var a = byCode[f[name].value];
      var b = form.querySelector('[data-field="' + name + '"] .tvn-sx-btn');
      b.innerHTML = '<span class="tvn-sx-v">' + esc(a.n) + '</span><span class="tvn-sx-s">' + esc(a.c) + (a.a ? ' · ' + esc(a.a) : '') + '</span>';
      b.setAttribute('aria-label', (name === 'tu' ? 'Điểm đi: ' : 'Điểm đến: ') + a.n + ' ' + a.c);
    }
    ['tu', 'den'].forEach(function (name) {
      var wrapper = form.querySelector('[data-field="' + name + '"]');
      var b = fieldBtn(wrapper);
      paintAirport(name);
      b.addEventListener('click', function () {
        panel.show(b, name === 'tu' ? 'Bay từ đâu?' : 'Bay đến đâu?', 'is-airport', function (body) {
          var input = el('input', 'tvn-sx-q'); input.type = 'search'; input.placeholder = 'Thành phố, sân bay hoặc mã (HAN, SGN…)';
          input.setAttribute('aria-label', 'Tìm sân bay'); input.autocomplete = 'off';
          var list = el('ul', 'tvn-sx-list'); list.setAttribute('role', 'listbox');
          body.appendChild(input); body.appendChild(list);
          var other = f[name === 'tu' ? 'den' : 'tu'].value, active = 0, items = [];
          function draw() {
            var q = fold(input.value.trim());
            items = data.airports.filter(function (a) { return a.c !== other && (!q || fold(a.n + ' ' + a.a + ' ' + a.c + ' ' + a.k).indexOf(q) > -1); });
            list.innerHTML = '';
            var group = null;
            items.forEach(function (a, i) {
              var g = a.vn ? 'Trong nước' : 'Quốc tế';
              if (!q && g !== group) { group = g; list.appendChild(el('li', 'tvn-sx-g', g)); }
              var li = el('li', 'tvn-sx-opt' + (i === active ? ' is-active' : '') + (a.c === f[name].value ? ' is-sel' : ''),
                '<span class="tvn-sx-code">' + esc(a.c) + '</span><span><b>' + esc(a.n) + '</b><small>' + esc((a.a ? 'Sân bay ' + a.a + ', ' : '') + a.k) + '</small></span>');
              li.setAttribute('role', 'option'); li.dataset.code = a.c;
              li.addEventListener('mousedown', function (e) { e.preventDefault(); pick(a.c); });
              list.appendChild(li);
            });
            if (!items.length) list.appendChild(el('li', 'tvn-sx-none', 'Chưa có sân bay phù hợp. Thử tên thành phố hoặc mã 3 chữ.'));
          }
          function pick(code) {
            f[name].value = code; paintAirport(name); panel.hide();
            var next = name === 'tu' ? form.querySelector('[data-field="den"] .tvn-sx-btn') : form.querySelector('[data-field="di"] .tvn-sx-btn');
            if (next) next.click();
          }
          input.addEventListener('input', function () { active = 0; draw(); });
          input.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowDown') { active = Math.min(active + 1, items.length - 1); draw(); e.preventDefault(); }
            else if (e.key === 'ArrowUp') { active = Math.max(active - 1, 0); draw(); e.preventDefault(); }
            else if (e.key === 'Enter') { e.preventDefault(); if (items[active]) pick(items[active].c); }
          });
          draw();
          setTimeout(function () { input.focus(); }, 30);
        });
      });
    });
    var swap = form.querySelector('.tvn-sx-swap');
    swap.addEventListener('click', function () {
      var t = f.tu.value; f.tu.value = f.den.value; f.den.value = t;
      paintAirport('tu'); paintAirport('den');
      swap.classList.remove('is-spin'); void swap.offsetWidth; swap.classList.add('is-spin');
    });

    /* ----- Ngày ----- */
    var dBtn = fieldBtn(form.querySelector('[data-field="di"]'));
    var rBtn = fieldBtn(form.querySelector('[data-field="ve"]'));
    function paintDates() {
      dBtn.innerHTML = '<span class="tvn-sx-v">' + (nice(f.di.value) || 'Chọn ngày') + '</span>';
      rBtn.innerHTML = isRound() ? '<span class="tvn-sx-v">' + (nice(f.ve.value) || '<span class="tvn-sx-ph">Chọn ngày về</span>') + '</span>'
        : '<span class="tvn-sx-v"><span class="tvn-sx-ph">Thêm ngày về</span></span>';
    }
    function calendar(which) {
      var picking = which; // 'di' | 've'
      var first = parse(f[which].value) || parse(f.di.value) || parse(data.today);
      var view = new Date(first.getFullYear(), first.getMonth(), 1);
      var min = parse(data.today), max = parse(data.max);
      panel.show(which === 'di' ? dBtn : rBtn, isRound() ? 'Chọn ngày đi và ngày về' : 'Chọn ngày đi', 'is-cal', function (body) {
        var nav = el('div', 'tvn-sx-calnav');
        var prev = el('button', '', '‹'), next = el('button', '', '›');
        prev.type = next.type = 'button'; prev.setAttribute('aria-label', 'Tháng trước'); next.setAttribute('aria-label', 'Tháng sau');
        var hint = el('span', 'tvn-sx-hint');
        nav.appendChild(prev); nav.appendChild(hint); nav.appendChild(next);
        var months = el('div', 'tvn-sx-months');
        body.appendChild(nav); body.appendChild(months);
        function draw() {
          hint.textContent = picking === 've' ? 'Chọn ngày về' : 'Chọn ngày đi';
          months.innerHTML = '';
          var count = mq.matches ? 1 : 2;
          for (var m = 0; m < count; m++) {
            var start = new Date(view.getFullYear(), view.getMonth() + m, 1);
            var box = el('div', 'tvn-sx-month');
            box.appendChild(el('h3', '', MONTH(start.getMonth()) + ', ' + start.getFullYear()));
            var grid = el('div', 'tvn-sx-grid');
            ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].forEach(function (d) { grid.appendChild(el('span', 'tvn-sx-dow', d)); });
            var pad = (start.getDay() + 6) % 7;
            for (var p = 0; p < pad; p++) grid.appendChild(el('span'));
            var days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
            for (var d = 1; d <= days; d++) {
              var day = new Date(start.getFullYear(), start.getMonth(), d), s = iso(day);
              var b = el('button', 'tvn-sx-day', String(d)); b.type = 'button'; b.dataset.d = s;
              var lo = picking === 've' && f.di.value ? parse(f.di.value) : min;
              if (day < lo || day > max) b.disabled = true;
              if (s === f.di.value) b.classList.add('is-start');
              if (isRound() && s === f.ve.value) b.classList.add('is-end');
              if (isRound() && f.di.value && f.ve.value && s > f.di.value && s < f.ve.value) b.classList.add('is-in');
              if (s === data.today) b.classList.add('is-today');
              b.setAttribute('aria-label', nice(s));
              grid.appendChild(b);
            }
            box.appendChild(grid); months.appendChild(box);
          }
          prev.disabled = view <= new Date(min.getFullYear(), min.getMonth(), 1);
          next.disabled = new Date(view.getFullYear(), view.getMonth() + count, 1) > max;
        }
        months.addEventListener('click', function (e) {
          var b = e.target.closest('.tvn-sx-day'); if (!b || b.disabled) return;
          if (picking === 'di') {
            f.di.value = b.dataset.d;
            if (f.ve.value && f.ve.value < f.di.value) f.ve.value = '';
            if (isRound()) { picking = 've'; draw(); paintDates(); return; }
          } else { f.ve.value = b.dataset.d; }
          paintDates(); panel.hide();
        });
        prev.addEventListener('click', function () { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); draw(); });
        next.addEventListener('click', function () { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); draw(); });
        draw();
      });
    }
    dBtn.addEventListener('click', function () { calendar('di'); });
    rBtn.addEventListener('click', function () {
      if (!isRound()) { form.querySelector('input[name="loai"][value="2"]').checked = true; syncTrip(); }
      calendar(f.di.value ? 've' : 'di');
    });

    /* ----- Hành khách ----- */
    var pBtn = fieldBtn(form.querySelector('[data-field="pax"]'));
    function paintPax() {
      var p = [f.nl.value + ' người lớn']; if (+f.te.value) p.push(f.te.value + ' trẻ em'); if (+f.eb.value) p.push(f.eb.value + ' em bé');
      pBtn.innerHTML = '<span class="tvn-sx-v">' + p.join(', ') + '</span>';
    }
    pBtn.addEventListener('click', function () {
      panel.show(pBtn, 'Hành khách', 'is-pax', function (body) {
        var rows = [['nl', 'Người lớn', 'Từ 12 tuổi'], ['te', 'Trẻ em', '2 đến 11 tuổi'], ['eb', 'Em bé', 'Dưới 2 tuổi, ngồi cùng người lớn']];
        var note = el('p', 'tvn-sx-note', 'Tối đa 9 khách (người lớn và trẻ em). Mỗi em bé đi cùng 1 người lớn.');
        rows.forEach(function (r) {
          var row = el('div', 'tvn-sx-step');
          row.innerHTML = '<span><b>' + r[1] + '</b><small>' + r[2] + '</small></span>';
          var ctl = el('span', 'tvn-sx-ctl');
          var minus = el('button', '', '−'), val = el('output'), plus = el('button', '', '+');
          minus.type = plus.type = 'button'; minus.setAttribute('aria-label', 'Bớt ' + r[1].toLowerCase()); plus.setAttribute('aria-label', 'Thêm ' + r[1].toLowerCase());
          ctl.appendChild(minus); ctl.appendChild(val); ctl.appendChild(plus); row.appendChild(ctl); body.appendChild(row);
          function lim() {
            var nl = +f.nl.value, te = +f.te.value, eb = +f.eb.value, v = +f[r[0]].value;
            var lo = r[0] === 'nl' ? Math.max(1, eb) : 0;
            var hi = r[0] === 'eb' ? Math.min(4, nl) : 9 - (nl + te) + v;
            minus.disabled = v <= lo; plus.disabled = v >= hi; val.textContent = v;
          }
          row.lim = lim;
          minus.addEventListener('click', function () { f[r[0]].value = +f[r[0]].value - 1; refresh(); });
          plus.addEventListener('click', function () { f[r[0]].value = +f[r[0]].value + 1; refresh(); });
        });
        body.appendChild(note);
        var done = el('button', 'tvn-sx-done', 'Xong'); done.type = 'button';
        done.addEventListener('click', function () { panel.hide(); pBtn.focus(); });
        body.appendChild(done);
        function refresh() { [].forEach.call(body.querySelectorAll('.tvn-sx-step'), function (r) { r.lim(); }); paintPax(); }
        refresh();
      });
    });

    form.addEventListener('submit', function (e) {
      if (!isRound()) f.ve.value = '';
      else if (!f.ve.value) { e.preventDefault(); calendar(f.di.value ? 've' : 'di'); return; }
      var go = form.querySelector('.tvn-sx-go'); go.classList.add('is-busy');
      skeleton(form);
    });
    syncTrip(); paintPax();
  }

  /* Khung chờ khi đang tìm: ẩn kết quả cũ, hiện 3 thẻ xám (không dịch bố cục khi trang mới tải về). */
  function skeleton(form) {
    if (document.querySelector('.tvn-skel')) return;
    var host = form.closest('.tvn-sum') || form.closest('.tvn-hero2-search') || form;
    var sk = document.createElement('div');
    sk.className = 'tvn-skel'; sk.setAttribute('role', 'status');
    sk.innerHTML = '<span class="tvn-skel-t">Đang tìm chuyến bay phù hợp…</span>' + new Array(4).join('<div class="tvn-skel-c"><i></i><i></i><i></i></div>');
    [].forEach.call(document.querySelectorAll('.tvn-res,.tvn-days,.tvn-steps,.tvn-empty,.tvn-err'), function (n) { n.hidden = true; });
    host.parentNode.insertBefore(sk, host.nextSibling);
  }

  function init() { [].forEach.call(document.querySelectorAll('[data-tvn-search]'), enhance); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
