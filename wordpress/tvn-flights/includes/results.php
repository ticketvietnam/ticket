<?php
/**
 * Trang kết quả (đợt 4): thanh tóm tắt có nút sửa, dải ngày ±3 kèm giá, chip lọc (hãng, giờ bay, bay thẳng),
 * sắp xếp, thẻ chuyến 3 tầng, huy hiệu mã hãng (chữ, không dùng logo có thương hiệu).
 * Lọc/sắp xếp chạy ở trình duyệt (assets/tvn-results.js); không JS thì vẫn thấy đủ chuyến, rẻ nhất trước.
 */
if (!defined('ABSPATH')) exit;

/** Màu huy hiệu mã hãng (màu trung tính gợi nhận diện, không phải logo). */
function tvn_airline_badge($code) {
    $c = ['VN' => '#1d5c7a', 'VJ' => '#c7312b', 'QH' => '#1f7a5c', 'VU' => '#a15c07', 'BL' => '#3f4d8f'];
    return '<span class="tvn-al" style="background:' . esc_attr($c[$code] ?? '#475569') . '" aria-hidden="true">' . esc_html($code) . '</span>';
}

/** Tên hạng dễ hiểu thay cho mã đặt chỗ thô (E1, K, I1ECO…). */
function tvn_cabin_label($class) {
    $c = strtoupper((string) $class);
    if (preg_match('/^(C|J|D|I|Z|SB)$/', $c) || strpos($c, 'BUS') !== false || strpos($c, 'DLX') !== false) return 'Hạng cao cấp';
    return 'Phổ thông';
}

function tvn_daypart($hhmm) {
    $h = (int) substr($hhmm, 0, 2);
    if ($h < 5) return 'dem';
    if ($h < 12) return 'sang';
    if ($h < 18) return 'chieu';
    return 'toi';
}

function tvn_dur($min) { return (int) floor($min / 60) . 'g' . sprintf('%02d', $min % 60) . 'p'; }

function tvn_short_date($ymd) {
    $ts = strtotime($ymd . ' 12:00:00');
    $d = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return $d[(int) gmdate('w', $ts)] . ', ' . gmdate('d/m', $ts);
}

/** Thanh tóm tắt: chặng · ngày · khách, nút "Sửa" mở lại ô tìm đầy đủ. */
function tvn_search_summary($q) {
    $ap = tvn_airports();
    $pax = tvn_pax_label($q['nl'], $q['te'], $q['eb']);
    $dates = tvn_short_date($q['di']) . ($q['ve'] ? ' – ' . tvn_short_date($q['ve']) : '');
    ob_start(); ?>
    <details class="tvn-sum">
      <summary>
        <span class="tvn-sum-od"><b><?php echo esc_html($ap[$q['tu']][0] ?? $q['tu']); ?></b> <?php echo tvn_icon($q['ve'] ? 'arrow-left-right' : 'arrow-right', 16); ?> <b><?php echo esc_html($ap[$q['den']][0] ?? $q['den']); ?></b></span>
        <span class="tvn-sum-meta"><?php echo esc_html($dates . ' · ' . $pax . ' · ' . ($q['ve'] ? 'Khứ hồi' : 'Một chiều')); ?></span>
        <span class="tvn-sum-edit"><?php echo tvn_icon('search', 16); ?> Sửa</span>
      </summary>
      <div class="tvn-sum-form"><?php echo tvn_search_form($q, true); ?></div>
    </details>
    <?php return ob_get_clean();
}

/** Dải ngày ±3 quanh ngày đi. Chế độ thật chỉ dùng giá đã nhớ (không gọi Tripota thêm 6 lần). */
function tvn_date_strip($q) {
    $today = wp_date('Y-m-d');
    $max = wp_date('Y-m-d', time() + 364 * DAY_IN_SECONDS);
    $live = tvn_tp_mode() === 'live';
    $cells = [];
    for ($i = -3; $i <= 3; $i++) {
        $d = gmdate('Y-m-d', strtotime($q['di'] . ' 12:00:00') + $i * DAY_IN_SECONDS);
        if ($d < $today || $d > $max || ($q['ve'] && $d > $q['ve'])) continue;
        $price = 0;
        if ($live) {
            $price = (int) get_transient('tvn_route_min_' . $q['tu'] . $q['den'] . $d);
        } elseif (!$q['ve']) {
            $o = tvn_mock_search($q['tu'], $q['den'], $d, null, $q['nl'], $q['te'], $q['eb']);
            $price = $o ? (int) tvn_apply_fee($o[0], tvn_fee_rules())['total'] : 0;
        }
        $cells[] = [$d, $price];
    }
    $min = min(array_filter(array_column($cells, 1)) ?: [0]);
    ob_start(); ?>
    <nav class="tvn-days" aria-label="Đổi ngày đi">
      <?php foreach ($cells as [$d, $p]):
          $url = add_query_arg(array_merge($q, ['di' => $d, 'tim' => 1, 'loai' => $q['ve'] ? 2 : 1]), get_permalink());
          $cur = $d === $q['di']; ?>
        <a class="tvn-day<?php echo $cur ? ' is-cur' : ''; echo $p && $p === $min ? ' is-min' : ''; ?>" href="<?php echo esc_url($url); ?>"<?php echo $cur ? ' aria-current="date"' : ''; ?>>
          <span><?php echo esc_html(tvn_short_date($d)); ?></span>
          <b><?php echo $p ? esc_html(number_format($p / 1000, 0, ',', '.') . 'K') : '–'; ?></b>
        </a>
      <?php endforeach; ?>
    </nav>
    <?php return ob_get_clean();
}

function tvn_render_results($offers, $mode = 'mock', $q = null) {
    $al = tvn_airlines();
    $count = count($offers);
    ob_start();
    echo tvn_steps_nav(0, 0, null);
    if ($q) echo tvn_date_strip($q);
    if (!$offers): ?>
      <div class="tvn-empty"><?php echo tvn_icon('plane', 28); ?><p><b>Không còn chuyến phù hợp cho ngày này.</b><br>Thử chọn ngày khác ở dải ngày phía trên hoặc đổi chặng bay.</p></div>
    <?php return ob_get_clean(); endif;
    $carriers = [];
    foreach ($offers as $o) foreach ($o['legs'] as $l) $carriers[$l['carrier']] = $al[$l['carrier']] ?? $l['carrier'];
    ksort($carriers);
    wp_enqueue_script('tvn-results', plugins_url('assets/tvn-results.js', __DIR__), [], (string) filemtime(plugin_dir_path(__DIR__) . 'assets/tvn-results.js'), ['in_footer' => true, 'strategy' => 'defer']);
    ?>
    <div class="tvn-res" data-tvn-results>
      <div class="tvn-res-bar">
        <p class="tvn-count" aria-live="polite"><b data-count><?php echo $count; ?></b> chuyến<?php echo $mode === 'mock' ? ' · dữ liệu mẫu' : ''; ?></p>
        <label class="tvn-sort"><span class="screen-reader-text">Sắp xếp</span><?php echo tvn_icon('sliders-horizontal', 16); ?>
          <select data-sort><option value="gia">Giá thấp nhất</option><option value="som">Cất cánh sớm nhất</option><option value="nhanh">Bay nhanh nhất</option></select></label>
      </div>
      <div class="tvn-chips" role="group" aria-label="Lọc chuyến" hidden>
        <button type="button" class="tvn-chip2" data-f="thang" aria-pressed="false">Bay thẳng</button>
        <?php foreach ([['sang', 'sunrise', 'Sáng'], ['chieu', 'sun', 'Chiều'], ['toi', 'sunset', 'Tối'], ['dem', 'moon', 'Đêm']] as [$k, $ic, $lb]): ?>
          <button type="button" class="tvn-chip2" data-f="gio" data-v="<?php echo $k; ?>" aria-pressed="false"><?php echo tvn_icon($ic, 15) . ' ' . esc_html($lb); ?></button>
        <?php endforeach; ?>
        <?php if (count($carriers) > 1) foreach ($carriers as $c => $name): ?>
          <button type="button" class="tvn-chip2" data-f="hang" data-v="<?php echo esc_attr($c); ?>" aria-pressed="false"><?php echo tvn_airline_badge($c) . ' ' . esc_html($name); ?></button>
        <?php endforeach; ?>
      </div>
      <p class="tvn-note"><?php echo tvn_icon('info', 14); ?> Giá là tổng tiền cho cả đoàn, đã gồm phí dịch vụ. Hành lý và điều kiện đổi, hoàn theo hạng vé của hãng.</p>
      <ol class="tvn-fcs">
      <?php foreach ($offers as $i => $o):
          $first = $o['legs'][0];
          $dep = substr($first['start'], 11, 5);
          $dur = array_sum(array_column($o['legs'], 'duration'));
          $direct = !array_filter($o['legs'], fn($l) => !empty($l['stops']));
          $cs = array_unique(array_column($o['legs'], 'carrier'));
          $minSeats = min(array_map(fn($l) => (int) $l['seats'], $o['legs'])); ?>
        <li class="tvn-fc" data-gia="<?php echo (int) $o['total']; ?>" data-som="<?php echo esc_attr(str_replace(':', '', $dep)); ?>" data-nhanh="<?php echo (int) $dur; ?>" data-gio="<?php echo tvn_daypart($dep); ?>" data-hang="<?php echo esc_attr(implode(' ', $cs)); ?>" data-thang="<?php echo $direct ? 1 : 0; ?>" data-i="<?php echo (int) $i; ?>">
          <div class="tvn-fc-main">
          <?php foreach ($o['legs'] as $n => $l):
              $s = substr($l['start'], 11, 5); $e = substr($l['end'], 11, 5); ?>
            <div class="tvn-cl">
              <?php if (count($o['legs']) > 1): ?><span class="tvn-cl-dir"><?php echo $n ? 'Chiều về' : 'Chiều đi'; ?> · <?php echo esc_html(tvn_short_date(substr($l['start'], 0, 10))); ?></span><?php endif; ?>
              <div class="tvn-cl-al"><?php echo tvn_airline_badge($l['carrier']); ?><div><b><?php echo esc_html($al[$l['carrier']] ?? $l['carrier']); ?></b><span><?php echo esc_html($l['flight'] . ' · ' . tvn_cabin_label($l['class'])); ?></span></div></div>
              <div class="tvn-cl-t">
                <div class="tvn-cl-p"><b><?php echo esc_html($s); ?></b><span><?php echo esc_html($l['from']); ?></span></div>
                <div class="tvn-cl-line"><span><?php echo esc_html(tvn_dur((int) $l['duration'])); ?></span><i aria-hidden="true"></i><span class="<?php echo empty($l['stops']) ? 'is-ok' : ''; ?>"><?php echo empty($l['stops']) ? 'Bay thẳng' : (int) $l['stops'] . ' điểm dừng'; ?></span></div>
                <div class="tvn-cl-p is-end"><b><?php echo esc_html($e); ?></b><span><?php echo esc_html($l['to']); ?></span></div>
              </div>
            </div>
          <?php endforeach; ?>
            <ul class="tvn-cl-tags">
              <li><?php echo tvn_icon('briefcase', 14); ?> Xách tay <?php echo esc_html($first['hand'] ?: 'theo hãng'); ?></li>
              <li class="<?php echo $first['checked'] ? '' : 'is-no'; ?>"><?php echo tvn_icon('luggage', 14); ?> <?php echo $first['checked'] ? 'Ký gửi ' . esc_html($first['checked']) : 'Chưa gồm ký gửi'; ?></li>
              <li class="<?php echo $first['no_refund'] ? 'is-no' : ''; ?>"><?php echo tvn_icon('refresh-ccw', 14); ?> <?php echo $first['no_refund'] ? 'Không hoàn' : 'Hoàn, đổi có phí'; ?></li>
              <?php if ($minSeats > 0 && $minSeats <= 5): ?><li class="is-warn"><?php echo tvn_icon('users', 14); ?> Còn <?php echo $minSeats; ?> chỗ</li><?php endif; ?>
            </ul>
          </div>
          <div class="tvn-fc-buy">
            <span class="tvn-fc-total"><?php echo esc_html(tvn_money($o['total'])); ?></span>
            <span class="tvn-fc-sub"><?php echo esc_html('Tổng cho ' . tvn_pax_label(...array_values(tvn_offer_pax($o)))); ?></span>
            <a class="tvn-btn" href="<?php echo esc_url(tvn_page_url('tvn_page_book', ['offer' => $o['id']])); ?>">Chọn <?php echo tvn_icon('arrow-right', 18); ?></a>
          </div>
        </li>
      <?php endforeach; ?>
      </ol>
      <p class="tvn-empty is-filter" hidden>Không có chuyến khớp bộ lọc. <button type="button" class="tvn-link" data-reset>Bỏ lọc</button></p>
    </div>
    <?php return ob_get_clean();
}

/** Số khách của một lựa chọn [nl, te, eb] (giá trị mặc định 1 người lớn nếu thiếu). */
function tvn_offer_pax($o) {
    $p = $o['pax'] ?? [];
    return [(int) ($p['adt'] ?? $p['nl'] ?? 1), (int) ($p['chd'] ?? $p['te'] ?? 0), (int) ($p['inf'] ?? $p['eb'] ?? 0)];
}
