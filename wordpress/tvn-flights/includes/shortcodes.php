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
        if ($err) {
            echo '<p class="tvn-error">' . esc_html($err) . '</p>';
        } else {
            $offers = tvn_mock_search($q['tu'], $q['den'], $q['di'], $q['ve'] ?: null, $q['nl'], $q['te'], $q['eb']);
            tvn_save_offers($offers);
            echo tvn_render_results($offers);
        }
    }
    return ob_get_clean();
});

function tvn_render_results($offers) {
    $al = tvn_airlines();
    ob_start(); ?>
    <p class="tvn-count"><?php echo count($offers); ?> lựa chọn, giá thấp nhất trước. Giá đã gồm phí dịch vụ.</p>
    <div class="tvn-results">
    <?php foreach ($offers as $o): ?>
        <div class="tvn-offer">
            <div class="tvn-offer-legs">
                <?php foreach ($o['legs'] as $leg): ?>
                    <div class="tvn-leg">
                        <strong><?php echo esc_html(substr($leg['start'], 11, 5)); ?> → <?php echo esc_html(substr($leg['end'], 11, 5)); ?></strong>
                        <span><?php echo esc_html($al[$leg['carrier']] ?? $leg['carrier']); ?> <?php echo esc_html($leg['flight']); ?> · <?php echo esc_html($leg['from'] . '–' . $leg['to']); ?> · <?php echo (int) floor($leg['duration'] / 60); ?>g<?php echo sprintf('%02d', $leg['duration'] % 60); ?></span>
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

/**
 * Xử lý form đặt vé ở template_redirect (trước khi có output, để chuyển hướng được).
 * Lưu ý: không đặt tên trường là "name" — WordPress coi đó là biến truy vấn và trả 404.
 */
$GLOBALS['tvn_book_errors'] = [];
add_action('template_redirect', function () {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !isset($_POST['tvn_book_nonce'])) return;
    $offer = tvn_get_offer($_POST['offer'] ?? '');
    if (!$offer) return;
    $errors = [];
    if (!wp_verify_nonce($_POST['tvn_book_nonce'], 'tvn_book')) $errors[] = 'Phiên làm việc hết hạn, tải lại trang.';
    $v = tvn_book_values();
    if (!$v['name']) $errors[] = 'Nhập họ tên người liên hệ.';
    if (!is_email($v['email'])) $errors[] = 'Email không hợp lệ.';
    if (!preg_match('/^(\+84|0)\d{9,10}$/', $v['phone'])) $errors[] = 'Số điện thoại không hợp lệ.';
    if (empty($_POST['tvn_terms'])) $errors[] = 'Cần đồng ý điều kiện vé.';
    $passengers = [];
    $i = 0;
    foreach (['adt', 'chd', 'inf'] as $type) {
        for ($n = 0; $n < $offer['pax'][$type]; $n++, $i++) {
            $pname = trim($v['pax'][$i] ?? '');
            if (!preg_match('/^[A-Z]+( [A-Z]+)+$/', $pname)) $errors[] = sprintf('Hành khách %d: nhập họ và tên không dấu, cách nhau bằng dấu cách.', $i + 1);
            $passengers[] = ['type' => $type, 'name' => $pname];
        }
    }
    if (!$errors) {
        $order = tvn_create_hold_order($offer, ['name' => $v['name'], 'email' => $v['email'], 'phone' => $v['phone']], $passengers);
        if (is_wp_error($order)) {
            $errors[] = $order->get_error_message();
        } else {
            // Email "đang giữ chỗ": dùng mẫu hóa đơn của WooCommerce (kèm link thanh toán).
            WC()->mailer()->customer_invoice($order);
            wp_safe_redirect($order->get_checkout_payment_url());
            exit;
        }
    }
    $GLOBALS['tvn_book_errors'] = $errors;
});

function tvn_book_values() {
    if (empty($_POST['tvn_book_nonce'])) return ['name' => '', 'email' => '', 'phone' => '', 'pax' => []];
    return [
        'name' => sanitize_text_field(wp_unslash($_POST['tvn_name'] ?? '')),
        'email' => sanitize_email(wp_unslash($_POST['tvn_email'] ?? '')),
        'phone' => preg_replace('/[^0-9+]/', '', (string) ($_POST['tvn_phone'] ?? '')),
        'pax' => array_map(fn($x) => strtoupper(remove_accents(sanitize_text_field(wp_unslash($x)))), (array) ($_POST['tvn_pax'] ?? [])),
    ];
}

/** [tvn_book]: nhập hành khách → giữ chỗ → chuyển sang trang thanh toán WooCommerce. */
add_shortcode('tvn_book', function () {
    $offer = tvn_get_offer($_REQUEST['offer'] ?? '');
    if (!$offer) {
        return '<p class="tvn-error">Lựa chọn đã hết hạn (quá 30 phút). <a href="' . esc_url(tvn_page_url('tvn_page_search')) . '">Tìm lại</a>.</p>';
    }
    $errors = $GLOBALS['tvn_book_errors'];
    $values = tvn_book_values();
    $labels = ['adt' => 'Người lớn', 'chd' => 'Trẻ em', 'inf' => 'Em bé'];
    ob_start(); ?>
    <div class="tvn-book">
        <h3>Chuyến đã chọn</h3>
        <?php foreach ($offer['legs'] as $leg): ?><p><?php echo esc_html(tvn_leg_label($leg)); ?></p><?php endforeach; ?>
        <table class="tvn-price">
            <?php foreach (['adt', 'chd', 'inf'] as $t): if (!$offer['pax'][$t]) continue; ?>
                <tr><td><?php echo esc_html($labels[$t]); ?> × <?php echo (int) $offer['pax'][$t]; ?></td><td><?php echo esc_html(tvn_money($offer['price_' . $t] * $offer['pax'][$t])); ?></td></tr>
            <?php endforeach; ?>
            <?php if ($offer['service_fee']): ?><tr><td>Phí dịch vụ</td><td><?php echo esc_html(tvn_money($offer['service_fee'])); ?></td></tr><?php endif; ?>
            <tr><th>Tổng</th><th><?php echo esc_html(tvn_money($offer['total'])); ?></th></tr>
        </table>
        <?php foreach ($errors as $e): ?><p class="tvn-error"><?php echo esc_html($e); ?></p><?php endforeach; ?>
        <form method="post">
            <?php wp_nonce_field('tvn_book', 'tvn_book_nonce'); ?>
            <input type="hidden" name="offer" value="<?php echo esc_attr($offer['id']); ?>">
            <h3>Người liên hệ</h3>
            <label>Họ tên<input name="tvn_name" value="<?php echo esc_attr($values['name']); ?>" required></label>
            <label>Email<input type="email" name="tvn_email" value="<?php echo esc_attr($values['email']); ?>" required></label>
            <label>Điện thoại<input name="tvn_phone" value="<?php echo esc_attr($values['phone']); ?>" required></label>
            <h3>Hành khách (họ tên không dấu như trên giấy tờ)</h3>
            <?php $i = 0; foreach (['adt', 'chd', 'inf'] as $t): for ($n = 0; $n < $offer['pax'][$t]; $n++, $i++): ?>
                <label><?php echo esc_html($labels[$t] . ' ' . ($n + 1)); ?><input name="tvn_pax[<?php echo $i; ?>]" value="<?php echo esc_attr($values['pax'][$i] ?? ''); ?>" placeholder="NGUYEN VAN AN" required></label>
            <?php endfor; endforeach; ?>
            <label class="tvn-check"><input type="checkbox" name="tvn_terms" value="1" required> Tôi đã đọc điều kiện vé và chính sách đổi/hoàn.</label>
            <button type="submit">Giữ chỗ và thanh toán</button>
        </form>
    </div>
    <?php return ob_get_clean();
});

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
        if ($order && isset($_POST['cancel_hold']) && wp_verify_nonce($_POST['_wpnonce'] ?? '', 'tvn_cancel_' . $order->get_id()) && $order->has_status('pending')) {
            $order->update_status('cancelled', 'Khách tự hủy giữ chỗ.');
            $msg = 'Đã hủy giữ chỗ.';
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
    foreach ($routes as [$from, $to]) {
        $offers = tvn_mock_search($from, $to, $date, null, 1, 0, 0);
        $min = $offers ? $offers[0]['total'] : 0;
        $url = add_query_arg(['tu' => $from, 'den' => $to, 'di' => $date, 'nl' => 1, 'tim' => 1], tvn_page_url('tvn_page_search'));
        $out .= sprintf('<a class="tvn-route" href="%s"><span class="tvn-route-name">%s → %s</span><span class="tvn-route-code">%s – %s</span><span class="tvn-route-price">từ <strong>%s</strong></span></a>',
            esc_url($url), esc_html($ap[$from][0]), esc_html($ap[$to][0]), $from, $to, esc_html(tvn_money($min)));
    }
    return $out . '</div>';
});
