<?php
if (!defined('ABSPATH')) exit;

/** [tvn_search]: ô tìm + kết quả (tải lại trang, không JS). */
add_shortcode('tvn_search', function () {
    if (empty($_GET['tim']) && ($route = tvn_current_route())) return tvn_route_page($route);
    $ap = tvn_airports();
    $q = [
        'tu' => strtoupper(sanitize_text_field($_GET['tu'] ?? 'HAN')),
        'den' => strtoupper(sanitize_text_field($_GET['den'] ?? 'SGN')),
        'di' => sanitize_text_field($_GET['di'] ?? wp_date('Y-m-d', time() + 7 * DAY_IN_SECONDS)),
        've' => sanitize_text_field($_GET['ve'] ?? ''),
        'nl' => max(1, min(9, (int) ($_GET['nl'] ?? 1))),
        'te' => max(0, min(8, (int) ($_GET['te'] ?? 0))),
        'eb' => max(0, min(4, (int) ($_GET['eb'] ?? 0))),
    ];
    $q['eb'] = min($q['eb'], $q['nl']);
    if (($_GET['loai'] ?? '') === '1') $q['ve'] = '';
    ob_start();
    if (empty($_GET['tim'])) {
        echo tvn_search_form($q);
    } else {
        $err = '';
        if (!isset($ap[$q['tu']], $ap[$q['den']]) || $q['tu'] === $q['den']) $err = 'Điểm đi và điểm đến không hợp lệ.';
        elseif (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $q['di']) || $q['di'] < wp_date('Y-m-d')) $err = 'Ngày đi không hợp lệ.';
        elseif ($q['ve'] && $q['ve'] < $q['di']) $err = 'Ngày về phải sau ngày đi.';
        elseif ($e = tvn_tp_date_error($q['di'])) $err = $e;
        elseif ($q['ve'] && ($e = tvn_tp_date_error($q['ve']))) $err = $e;
        if ($err) {
            echo tvn_search_form($q);
            echo '<div class="tvn-err" role="alert">' . tvn_icon('info', 20) . '<div><b>' . esc_html($err) . '</b><p>Sửa lại điều kiện tìm ở trên rồi bấm Tìm chuyến bay.</p></div></div>';
        } else {
            echo tvn_search_summary($q);
            try {
                $r = tvn_search_flights($q);
                // Không hiện tên hệ đặt chỗ/thông báo kỹ thuật cho khách; chi tiết lỗi đã ghi nhật ký ở tripota.php.
                if ($r['errors']) echo '<p class="tvn-note">' . tvn_icon('info', 14) . ' Một số hãng tạm thời chưa trả kết quả, danh sách có thể chưa đủ. Thử tìm lại sau ít phút.</p>';
                echo tvn_render_results($r['offers'], $r['mode'], $q);
            } catch (TVN_Tripota_Error $e) {
                $retry = add_query_arg(array_merge($q, ['tim' => 1]), get_permalink());
                echo '<div class="tvn-err" role="alert">' . tvn_icon('info', 24) . '<div><b>Chưa tải được danh sách chuyến bay.</b><p>' . esc_html(tvn_tp_public_message($e)) . '</p><a class="tvn-btn tvn-btn-secondary tvn-btn-sm" href="' . esc_url($retry) . '">Thử lại</a></div></div>';
            }
        }
    }
    return ob_get_clean();
});

// Trang kết quả: includes/results.php

// Luồng đặt vé 5 bước: includes/booking.php

/** [tvn_lookup]: tra cứu theo mã đặt chỗ + email; hủy giữ chỗ chưa thanh toán. */
add_shortcode('tvn_lookup', function () {
    $pnr = strtoupper(sanitize_text_field(wp_unslash($_REQUEST['pnr'] ?? '')));
    $email = sanitize_email(wp_unslash($_REQUEST['email'] ?? ''));
    $order = null;
    $msg = '';
    if ($pnr && $email && !tvn_rate_ok('lookup', 10, 15 * MINUTE_IN_SECONDS, false)) {
        $msg = 'Bạn đã tra cứu sai nhiều lần, vui lòng thử lại sau 15 phút.';
    } elseif ($pnr && $email) {
        $found = wc_get_orders(['limit' => 1, 'meta_key' => '_tvn_pnr', 'meta_value' => $pnr, 'billing_email' => $email]);
        $order = $found[0] ?? null;
        if (!$order) { $msg = 'Không tìm thấy đặt chỗ với mã và email này.'; tvn_rate_ok('lookup', PHP_INT_MAX, 15 * MINUTE_IN_SECONDS); }
        if ($order && ($m = tvn_lookup_handle_request($order))) $msg = $m;
        if ($order && isset($_POST['cancel_hold']) && wp_verify_nonce($_POST['_wpnonce'] ?? '', 'tvn_cancel_' . $order->get_id()) && $order->has_status('pending')) {
            $msg = tvn_cancel_hold($order, 'Khách tự hủy giữ chỗ.') ? 'Đã hủy giữ chỗ.' : 'Chưa hủy được trên hãng, hệ thống sẽ thử lại. Đặt chỗ sẽ không bị thu tiền nếu bạn không thanh toán.';
        }
    }
    ob_start(); ?>
    <div class="tvn-lk">
    <form class="tvn-lk-form" method="post">
        <p class="tvn-muted">Nhập mã đặt chỗ (6 ký tự, trong email xác nhận) và email đã dùng khi đặt.</p>
        <div class="tvn-lk-row">
            <label>Mã đặt chỗ<input name="pnr" value="<?php echo esc_attr($pnr); ?>" required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12"></label>
            <label>Email<input type="email" name="email" value="<?php echo esc_attr($email); ?>" required autocomplete="email"></label>
            <button type="submit" class="tvn-btn"><?php echo tvn_icon('search', 18); ?> Tra cứu</button>
        </div>
    </form>
    <?php if ($msg): ?><div class="<?php echo $order ? 'tvn-okmsg' : 'tvn-err'; ?>" role="<?php echo $order ? 'status' : 'alert'; ?>"><?php echo tvn_icon('info', 20); ?><div><b><?php echo esc_html($msg); ?></b></div></div><?php endif; ?>
    <?php if ($order):
        $v = tvn_status_view($order);
        $offer = $order->get_meta('_tvn_offer');
        $tickets = (array) ($order->get_meta('_tvn_tickets') ?: []);
        $by_name = [];
        foreach ($tickets as $t) $by_name[$t['name']] = $t['number']; ?>
        <section class="tvn-lk-card" aria-labelledby="tvn-lk-pnr">
            <header class="tvn-lk-top">
                <div><span class="tvn-muted tvn-small">Mã đặt chỗ</span><b id="tvn-lk-pnr" class="tvn-lk-pnr"><?php echo esc_html($order->get_meta('_tvn_pnr')); ?></b></div>
                <?php echo tvn_status_badge($order); ?>
            </header>
            <dl class="tvn-kv tvn-lk-st">
                <div><dt>Thanh toán</dt><dd><?php echo esc_html($v['pay']); ?></dd></div>
                <div><dt>Vé điện tử</dt><dd><?php echo esc_html($v['ticket']); ?></dd></div>
                <div><dt>Tổng tiền</dt><dd><?php echo esc_html(tvn_money($order->get_total())); ?></dd></div>
                <?php if ($v['key'] === 'cho-tt'): ?><div><dt>Hạn thanh toán</dt><dd><b><?php echo esc_html(wp_date('H:i d/m/Y', tvn_pay_deadline($order))); ?></b></dd></div><?php endif; ?>
            </dl>
            <h3>Hành trình</h3>
            <ul class="tvn-lk-legs">
            <?php foreach ((array) ($offer['legs'] ?? []) as $l): ?>
                <li><?php echo tvn_airline_badge($l['carrier']); ?><div><b><?php echo esc_html(tvn_airport_name($l['from']) . ' → ' . tvn_airport_name($l['to'])); ?></b><span><?php echo esc_html(tvn_short_date(substr($l['start'], 0, 10)) . ' · ' . substr($l['start'], 11, 5) . ' – ' . substr($l['end'], 11, 5) . ' · ' . $l['flight'] . ' · ' . tvn_cabin_label($l['class'])); ?></span><span><?php echo esc_html('Xách tay ' . ($l['hand'] ?: 'theo hãng') . ($l['checked'] ? ' · ký gửi ' . $l['checked'] : ' · chưa gồm ký gửi')); ?></span></div></li>
            <?php endforeach; ?>
            </ul>
            <h3>Hành khách</h3>
            <table class="tvn-table"><thead><tr><th scope="col">Họ tên</th><th scope="col">Số vé</th></tr></thead><tbody>
            <?php foreach (($order->get_meta('_tvn_passengers') ?: []) as $p): ?>
                <tr><td><?php echo esc_html($p['name']); ?> <span class="tvn-muted tvn-small">(<?php echo esc_html(['adt' => 'Người lớn', 'chd' => 'Trẻ em', 'inf' => 'Em bé'][$p['type']] ?? ''); ?>)</span></td>
                    <td><?php echo esc_html($by_name[$p['name']] ?? ($p['type'] === 'inf' ? 'Theo vé người lớn' : 'Chưa xuất')); ?></td></tr>
            <?php endforeach; ?>
            </tbody></table>
            <div class="tvn-lk-act">
            <?php if ($v['key'] === 'cho-tt'): ?>
                <a class="tvn-btn" href="<?php echo esc_url($order->get_checkout_payment_url()); ?>">Thanh toán</a>
                <form method="post">
                    <?php wp_nonce_field('tvn_cancel_' . $order->get_id()); ?>
                    <input type="hidden" name="pnr" value="<?php echo esc_attr($pnr); ?>"><input type="hidden" name="email" value="<?php echo esc_attr($email); ?>">
                    <button type="submit" name="cancel_hold" value="1" class="tvn-link" onclick="return confirm('Hủy giữ chỗ này? Chỗ sẽ được trả lại cho hãng.')">Hủy giữ chỗ</button>
                </form>
            <?php endif; ?>
            <?php if ($order->has_status('completed')): ?><a class="tvn-btn tvn-btn-secondary" href="<?php echo esc_url(tvn_eticket_url($order)); ?>" target="_blank" rel="noopener"><?php echo tvn_icon('file-text', 18); ?> Xem và in mặt vé</a><?php endif; ?>
            </div>
        </section>
        <?php $req = tvn_lookup_requests_html($order, $pnr, $email); if ($req): ?><section class="tvn-lk-card tvn-lk-req"><?php echo $req; ?></section><?php endif; ?>
    <?php endif; ?>
    <aside class="tvn-lk-help"><?php echo tvn_icon('headphones', 20); ?><div><b>Cần hỗ trợ?</b> <?php $ph = tvn_business('phone'); echo $ph ? 'Gọi <a href="tel:' . esc_attr(preg_replace('/[^\d+]/', '', $ph)) . '">' . esc_html($ph) . '</a>' : 'Liên hệ qua email ở chân trang'; ?> và đọc mã đặt chỗ để được hỗ trợ nhanh.</div></aside>
    </div>
    <?php
    return ob_get_clean();
});

// Trang order-pay của WooCommerce không bắt đăng nhập với khách vãng lai khi có key trong link.

/** [tvn_routes]: thẻ chặng phổ biến, giá thấp nhất ngày +7 (dữ liệu mẫu). */
add_shortcode('tvn_routes', function () {
    $routes = [['HAN', 'SGN'], ['SGN', 'HAN'], ['HAN', 'DAD'], ['SGN', 'DAD'], ['HAN', 'PQC'], ['SGN', 'PQC'], ['HAN', 'CXR'], ['SGN', 'HPH']];
    $ap = tvn_airports();
    $date = wp_date('Y-m-d', time() + 7 * DAY_IN_SECONDS);
    $out = '<div class="tvn-routes">';
    $live = tvn_tp_mode() === 'live';
    foreach ($routes as [$from, $to]) {
        // Chế độ thật: không gọi Tripota chỉ để trang trí trang chủ (tỉ lệ tra/đặt 500:1); dùng giá đã nhớ nếu có.
        $min = 0;
        if ($live) {
            $min = (int) get_transient('tvn_route_min_' . $from . $to . $date);
        } else {
            $offers = tvn_mock_search($from, $to, $date, null, 1, 0, 0);
            $min = $offers ? tvn_apply_fee($offers[0], tvn_fee_rules())['total'] : 0;
        }
        $url = add_query_arg(['tu' => $from, 'den' => $to, 'di' => $date, 'nl' => 1, 'tim' => 1], tvn_page_url('tvn_page_search'));
        $out .= sprintf('<a class="tvn-route" href="%s"><span class="tvn-route-name">%s → %s</span><span class="tvn-route-code">%s – %s</span><span class="tvn-route-price">%s</span></a>',
            esc_url($url), esc_html($ap[$from][0]), esc_html($ap[$to][0]), $from, $to, $min ? 'từ <strong>' . esc_html(tvn_money($min)) . '</strong>' : 'Xem giá');
    }
    return $out . '</div>';
});
