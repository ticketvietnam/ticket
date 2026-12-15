/* Bản đồ khám phá chặng bay: MapLibre + kiểu Travel của Wayfold, màu theo bản demo GitHub (slate + navy #0F4C81). */
(function () {
  'use strict';
  var NAVY = '#0F4C81';
  // Bảng màu giản lược: nền slate nhạt, nước xanh nhạt, bỏ bớt màu đường.
  var PALETTE = { background: '#F8FAFC', water: '#D6E4F0', green: '#EEF3EE', land: '#F1F5F9', road: '#FFFFFF', roadMajor: '#E2E8F0', casing: '#E2E8F0', rail: '#CBD5E1', label: '#64748B', labelStrong: '#334155', boundary: '#94A3B8' };
  var ISLANDS = [
    { name: 'Quần đảo Hoàng Sa (Việt Nam)', lng: 112.0, lat: 16.5 },
    { name: 'Quần đảo Trường Sa (Việt Nam)', lng: 114.3, lat: 9.6 }
  ];

  function recolor(style) {
    style.layers.forEach(function (l) {
      var p = l.paint || (l.paint = {});
      var id = l.id;
      if (l.type === 'background') p['background-color'] = PALETTE.background;
      else if (/^water$/.test(id) && l.type === 'fill') p['fill-color'] = PALETTE.water;
      else if (/^waterway/.test(id) && l.type === 'line') p['line-color'] = PALETTE.water;
      else if (/park|wood|grass/.test(id) && l.type === 'fill') p['fill-color'] = PALETTE.green;
      else if (/^landuse|landcover|aeroway_fill/.test(id) && l.type === 'fill') p['fill-color'] = PALETTE.land;
      else if (/casing/.test(id)) p['line-color'] = PALETTE.casing;
      else if (/rail|path_pedestrian/.test(id)) p['line-color'] = PALETTE.rail;
      else if (/motorway|trunk_primary/.test(id) && l.type === 'line') p['line-color'] = PALETTE.roadMajor;
      else if (/^(road|bridge|tunnel)_/.test(id) && l.type === 'line') p['line-color'] = PALETTE.road;
      else if (/^boundary/.test(id)) p['line-color'] = PALETTE.boundary;
      if (l.type === 'symbol' && l.layout && l.layout['text-field']) {
        // Tên tiếng Việt nếu có.
        l.layout['text-field'] = ['coalesce', ['get', 'name:vi'], ['get', 'name:latin'], ['get', 'name']];
        p['text-color'] = /capital|country/.test(id) ? PALETTE.labelStrong : PALETTE.label;
        p['text-halo-color'] = '#FFFFFF';
      }
    });
    return style;
  }

  // Cung cong nhẹ giữa hai điểm, chỉ để minh họa chặng bay.
  function arc(a, b) {
    var pts = [], n = 32;
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var cx = mx - dy * 0.18, cy = my + dx * 0.18;
    for (var i = 0; i <= n; i++) {
      var t = i / n, u = 1 - t;
      pts.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]);
    }
    return pts;
  }

  function init(root) {
    var data = JSON.parse(root.querySelector('.tvn-map-data').textContent);
    var canvas = root.querySelector('.tvn-map-canvas');
    var list = root.querySelector('.tvn-map-list');
    var buttons = root.querySelectorAll('[data-origin]');
    var origin = data.origins[0];
    var map;

    function ll(code) { var a = data.airports[code]; return [a.lng, a.lat]; }

    function select(dest, fly) {
      list.querySelectorAll('li').forEach(function (li) { li.classList.toggle('is-active', li.dataset.dest === dest); });
      if (map && map.getLayer('tvn-route-active')) {
        map.setFilter('tvn-route-active', ['==', ['get', 'dest'], dest || '']);
        map.setFilter('tvn-point-active', ['==', ['get', 'code'], dest || '']);
      }
      if (fly && map && dest) map.easeTo({ center: ll(dest), duration: 600 });
    }

    function render() {
      var fares = data.fares[origin] || {};
      list.innerHTML = '';
      Object.keys(fares).forEach(function (code) {
        var f = fares[code], a = data.airports[code];
        var li = document.createElement('li');
        li.dataset.dest = code;
        li.innerHTML = '<a href="' + f.url + '"><span class="tvn-map-city">' + a.name + '<small>' + origin + ' → ' + code + '</small></span><strong>' + f.label + '</strong></a>';
        li.addEventListener('mouseenter', function () { select(code, false); });
        li.addEventListener('focusin', function () { select(code, true); });
        list.appendChild(li);
      });
      if (!map || !map.getSource('tvn-points')) return;
      var lines = [], points = [];
      Object.keys(fares).forEach(function (code) {
        lines.push({ type: 'Feature', properties: { dest: code }, geometry: { type: 'LineString', coordinates: arc(ll(origin), ll(code)) } });
        points.push({ type: 'Feature', properties: { code: code, kind: 'dest', name: data.airports[code].name, price: fares[code].label, rank: fares[code].price }, geometry: { type: 'Point', coordinates: ll(code) } });
      });
      points.push({ type: 'Feature', properties: { code: origin, kind: 'origin', name: data.airports[origin].name, price: '', rank: 0 }, geometry: { type: 'Point', coordinates: ll(origin) } });
      map.getSource('tvn-routes').setData({ type: 'FeatureCollection', features: lines });
      map.getSource('tvn-points').setData({ type: 'FeatureCollection', features: points });
      select(null, false);
    }

    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        origin = b.dataset.origin;
        buttons.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        render();
      });
    });
    render();

    if (!window.maplibregl) { canvas.classList.add('is-fallback'); return; }
    fetch(data.style).then(function (r) { return r.json(); }).then(function (style) {
      map = new maplibregl.Map({
        container: canvas, style: recolor(style), bounds: [[102.0, 8.2], [115.2, 23.4]],
        fitBoundsOptions: { padding: 24 }, attributionControl: { compact: true }, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.on('load', function () {
        map.addSource('tvn-routes', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        map.addLayer({ id: 'tvn-route', type: 'line', source: 'tvn-routes', paint: { 'line-color': NAVY, 'line-opacity': 0.35, 'line-width': 1.5, 'line-dasharray': [2, 2] } });
        map.addLayer({ id: 'tvn-route-active', type: 'line', source: 'tvn-routes', filter: ['==', ['get', 'dest'], ''], paint: { 'line-color': NAVY, 'line-width': 3 } });
        map.addSource('tvn-islands', { type: 'geojson', data: { type: 'FeatureCollection', features: ISLANDS.map(function (i) { return { type: 'Feature', properties: { name: i.name }, geometry: { type: 'Point', coordinates: [i.lng, i.lat] } }; }) } });
        map.addLayer({ id: 'tvn-islands', type: 'symbol', source: 'tvn-islands', layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-max-width': 9, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': PALETTE.label, 'text-halo-color': '#FFFFFF', 'text-halo-width': 1 } });
        map.addSource('tvn-points', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        map.addLayer({ id: 'tvn-point', type: 'circle', source: 'tvn-points', paint: { 'circle-radius': ['case', ['==', ['get', 'kind'], 'origin'], 7, 5], 'circle-color': ['case', ['==', ['get', 'kind'], 'origin'], '#0F172A', '#FFFFFF'], 'circle-stroke-color': NAVY, 'circle-stroke-width': 2 } });
        map.addLayer({ id: 'tvn-point-active', type: 'circle', source: 'tvn-points', filter: ['==', ['get', 'code'], ''], paint: { 'circle-radius': 8, 'circle-color': NAVY, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 2 } });
        // Nhãn tên + giá: MapLibre tự ẩn nhãn chồng nhau, ưu tiên điểm đi rồi giá thấp.
        map.addLayer({ id: 'tvn-point-label', type: 'symbol', source: 'tvn-points', layout: {
          'text-field': ['case', ['==', ['get', 'kind'], 'origin'], ['format', ['get', 'name'], { 'font-scale': 1.05 }], ['format', ['get', 'name'], { 'font-scale': 0.95 }, '\n', {}, ['get', 'price'], { 'text-font': ['literal', ['Noto Sans Bold']] }]],
          'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.8, 'text-justify': 'auto',
          'symbol-sort-key': ['get', 'rank'] },
          paint: { 'text-color': ['case', ['==', ['get', 'kind'], 'origin'], '#0F172A', NAVY], 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.6 } });
        map.on('mouseenter', 'tvn-point', function (e) { map.getCanvas().style.cursor = 'pointer'; var c = e.features[0].properties.code; if (c !== origin) select(c, false); });
        map.on('mouseleave', 'tvn-point', function () { map.getCanvas().style.cursor = ''; });
        map.on('click', 'tvn-point', function (e) { var c = e.features[0].properties.code; var f = (data.fares[origin] || {})[c]; if (f) window.location.href = f.url; });
        render();
      });
    }).catch(function () { canvas.classList.add('is-fallback'); });
  }

  function boot() { document.querySelectorAll('[data-tvn-map]').forEach(init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
