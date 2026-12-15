<?php
if (!defined('ABSPATH')) exit;

/** [tvn_search]: ô tìm + kết quả (tải lại trang, không JS). */
add_shortcode('tvn_search', function () {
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
    $airport_opts = function ($sel) use ($ap) {
        $h = '';
        foreach ($ap as $code => $a) $h .= sprintf('<option value="%s"%s>%s (%s)</option>', esc_attr($code), selected($sel, $code, false), esc_html($a[0]), esc_html($code));
        return $h;
    };
    ob_start(); ?>
    <form class="tvn-search" method="get" action="<?php echo esc_url(tvn_page_url('tvn_page_search')); ?>">
        <label>Điểm đi<select name="tu"><?php echo $airport_opts($q['tu']); ?></select></label>
        <label>Điểm đến<select name="den"><?php echo $airport_opts($q['den']); ?></select></label>
        <label>Ngày đi<input type="date" name="di" value="<?php echo esc_attr($q['di']); ?>" min="<?php echo esc_attr(wp_date('Y-m-d')); ?>" required></label>
        <label>Ngày về (tùy chọn)<input type="date" name="ve" value="<?php echo esc_attr($q['ve']); ?>"></label>
        <label>Người lớn<input type="number" name="nl" min="1" max="9" value="<?php echo (int) $q['nl']; ?>"></label>
        <label>Trẻ em<input type="number" name="te" min="0" max="8" value="<?php echo (int) $q['te']; ?>"></label>
        <label>Em bé<input type="number" name="eb" min="0" max="4" value="<?php echo (int) $q['eb']; ?>"></label>
        <button type="submit" name="tim" value="1">Tìm chuyến bay</button>
    </form>
    <?php
    if (!empty($_GET['tim'])) {
        $err = '';
        if (!isset($ap[$q['tu']], $ap[$q['den']]) || $q['tu'] === $q['den']) $err = 'Điểm đi và điểm đến không hợp lệ.';
        elseif (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $q['di']) || $q['di'] < wp_date('Y-m-d')) $err = 'Ngày đi không hợp lệ.';
        elseif ($q['ve'] && $q['ve'] < $q['di']) $err = 'Ngày về phải sau ngày đi.';
        elseif ($e = tvn_tp_date_error($q['di'])) $err = $e;
        elseif ($q['ve'] && ($e = tvn_tp_date_error($q['ve']))) $err = $e;
        if ($err) {
            echo '<p class="tvn-error">' . esc_html($err) . '</p>';
        } else {
            try {
                $r = tvn_search_flights($q);
                foreach ($r['errors'] as $sys => $msg) echo '<p class="tvn-muted tvn-small">Không lấy được chuyến của hệ ' . esc_html($sys) . ': ' . esc_html($msg) . '</p>';
                echo tvn_render_results($r['offers'], $r['mode']);
            } catch (TVN_Tripota_Error $e) {
                echo '<p class="tvn-error">' . esc_html(tvn_tp_public_message($e)) . '</p>';
            }
        }
    }
    return ob_get_clean();
});

function tvn_render_results($offers, $mode = 'mock') {
    $al = tvn_airlines();
    ob_start(); ?>
    <?php echo tvn_steps_nav(0, 0, null); ?>
    <?php if (!$offers): ?><p class="tvn-count">Không còn chuyến phù hợp cho ngày này. Thử ngày khác hoặc chặng khác.</p><?php return ob_get_clean(); endif; ?>
    <p class="tvn-count"><?php echo count($offers); ?> lựa chọn, giá thấp nhất trước. Giá cho cả đoàn, đã gồm phí dịch vụ.<?php echo $mode === 'mock' ? ' Đang hiển thị dữ liệu mẫu.' : ''; ?></p>
    <div class="tvn-results">
    <?php foreach ($offers as $o): ?>
        <div class="tvn-offer">
            <div class="tvn-offer-legs">
                <?php foreach ($o['legs'] as $leg): ?>
                    <div class="tvn-leg">
                        <strong><?php echo esc_html(substr($leg['start'], 11, 5)); ?> → <?php echo esc_html(substr($leg['end'], 11, 5)); ?></strong>
                        <span><?php echo esc_html($al[$leg['carrier']] ?? $leg['carrier']); ?> <?php echo esc_html($leg['flight']); ?> · <?php echo esc_html($leg['from'] . '–' . $leg['to']); ?> · <?php echo (int) floor($leg['duration'] / 60); ?>g<?php echo sprintf('%02d', $leg['duration'] % 60); ?> · <?php echo empty($leg['stops']) ? 'bay thẳng' : (int) $leg['stops'] . ' điểm dừng'; ?></span>
                        <small>Hạng <?php echo esc_html($leg['class']); ?> · xách tay <?php echo esc_html($leg['hand']); ?> · <?php echo $leg['checked'] ? 'ký gửi ' . esc_html($leg['checked']) : 'không ký gửi'; ?> · <?php echo $leg['no_refund'] ? 'không hoàn' : 'được hoàn có phí'; ?> · còn <?php echo (int) $leg['seats']; ?> chỗ</small>
                    </div>
                <?php endforeach; ?>
            </div>
            <div class="tvn-offer-price">
                <strong><?php echo esc_html(tvn_money($o['total'])); ?></strong>
                <a class="tvn-btn" href="<?php echo esc_url(tvn_page_url('tvn_page_book', ['offer' => $o['id']])); ?>">Chọn</a>
            </div>
        </div>
    <?php endforeach; ?>
    </div>
    <?php return ob_get_clean();
}

// Luồng đặt vé 5 bước: includes/booking.php

/** [tvn_lookup]: tra cứu theo mã đặt chỗ + email; hủy giữ chỗ chưa thanh toán. */
add_shortcode('tvn_lookup', function () {
    $pnr = strtoupper(sanitize_text_field(wp_unslash($_REQUEST['pnr'] ?? '')));
    $email = sanitize_email(wp_unslash($_REQUEST['email'] ?? ''));
    $order = null;
    $msg = '';
    if ($pnr && $email) {
        $found = wc_get_orders(['limit' => 1, 'meta_key' => '_tvn_pnr', 'meta_value' => $pnr, 'billing_email' => $email]);
        $order = $found[0] ?? null;
        if (!$order) $msg = 'Không tìm thấy đặt chỗ với mã và email này.';
        if ($order && ($m = tvn_lookup_handle_request($order))) $msg = $m;
        if ($order && isset($_POST['cancel_hold']) && wp_verify_nonce($_POST['_wpnonce'] ?? '', 'tvn_cancel_' . $order->get_id()) && $order->has_status('pending')) {
            $msg = tvn_cancel_hold($order, 'Khách tự hủy giữ chỗ.') ? 'Đã hủy giữ chỗ.' : 'Chưa hủy được trên hãng, hệ thống sẽ thử lại. Đặt chỗ sẽ không bị thu tiền nếu bạn không thanh toán.';
        }
    }
    $status = ['pending' => 'Đang giữ chỗ, chờ thanh toán', 'processing' => 'Đã thanh toán, đang xuất vé', 'completed' => 'Đã xuất vé', 'cancelled' => 'Đã hủy', 'on-hold' => 'Đang xử lý', 'refunded' => 'Đã hoàn tiền', 'failed' => 'Thanh toán lỗi'];
    ob_start(); ?>
    <form class="tvn-search" method="post">
        <label>Mã đặt chỗ<input name="pnr" value="<?php echo esc_attr($pnr); ?>" required></label>
        <label>Email<input type="email" name="email" value="<?php echo esc_attr($email); ?>" required></label>
        <button type="submit">Tra cứu</button>
    </form>
    <?php if ($msg): ?><p class="tvn-error"><?php echo esc_html($msg); ?></p><?php endif; ?>
    <?php if ($order): ?>
        <p>Trạng thái: <strong><?php echo esc_html($status[$order->get_status()] ?? $order->get_status()); ?></strong> · Tổng <?php echo esc_html(tvn_money($order->get_total())); ?></p>
        <?php echo tvn_booking_html($order); ?>
        <?php if ($order->has_status('completed')): ?><p><a class="tvn-btn tvn-btn-secondary" href="<?php echo esc_url(tvn_eticket_url($order)); ?>" target="_blank">Xem và in mặt vé</a></p><?php endif; ?>
        <?php echo tvn_lookup_requests_html($order, $pnr, $email); ?>
        <?php if ($order->has_status('pending') && !tvn_hold_expired($order)): ?>
            <p><a class="tvn-btn" href="<?php echo esc_url($order->get_checkout_payment_url()); ?>">Thanh toán</a></p>
            <form method="post">
                <?php wp_nonce_field('tvn_cancel_' . $order->get_id()); ?>
                <input type="hidden" name="pnr" value="<?php echo esc_attr($pnr); ?>"><input type="hidden" name="email" value="<?php echo esc_attr($email); ?>">
                <button type="submit" name="cancel_hold" value="1" class="tvn-link">Hủy giữ chỗ</button>
            </form>
        <?php endif; ?>
    <?php endif;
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
