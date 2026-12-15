<?php
/**
 * Đơn vé = đơn WooCommerce. Trạng thái:
 *   pending (đang giữ chỗ, chờ thanh toán) → processing (đã thanh toán, chờ xuất) → completed (đã xuất vé)
 *   pending quá hạn giữ chỗ → cancelled; xuất lỗi → on-hold (nhân viên xử lý).
 * Việc nền dùng Action Scheduler có sẵn trong WooCommerce (chạy qua WP-Cron).
 */
if (!defined('ABSPATH')) exit;

function tvn_save_offers($offers) {
    foreach ($offers as $o) set_transient('tvn_offer_' . $o['id'], $o, 30 * MINUTE_IN_SECONDS);
}

function tvn_get_offer($id) {
    $id = preg_replace('/[^a-f0-9]/', '', (string) $id);
    return $id ? get_transient('tvn_offer_' . $id) : false;
}

function tvn_leg_label($leg) {
    $ap = tvn_airports();
    return sprintf('%s %s → %s %s %s',
        $leg['flight'], $ap[$leg['from']][0] ?? $leg['from'], $ap[$leg['to']][0] ?? $leg['to'],
        substr($leg['start'], 11, 5), date_i18n('d/m/Y', strtotime($leg['start'])));
}

/**
 * Giữ chỗ + tạo đơn WooCommerce. Trả về WC_Order hoặc WP_Error.
 */
function tvn_create_hold_order($offer, $contact, $passengers) {
    $hold = tvn_mock_hold($contact['email']);
    if (is_wp_error($hold)) return $hold;

    $order = wc_create_order(['status' => 'pending', 'customer_id' => get_current_user_id()]);
    if (is_wp_error($order)) return $order;

    $product = wc_get_product((int) get_option('tvn_ticket_product_id'));
    $item = new WC_Order_Item_Product();
    if ($product) $item->set_product($product);
    $route = implode(' / ', array_map('tvn_leg_label', $offer['legs']));
    $item->set_name('Vé máy bay ' . $route);
    $item->set_quantity(1);
    $item->set_subtotal($offer['net']);
    $item->set_total($offer['net']);
    $order->add_item($item);

    if ($offer['service_fee'] > 0) {
        $fee = new WC_Order_Item_Fee();
        $fee->set_name('Phí dịch vụ');
        $fee->set_amount($offer['service_fee']);
        $fee->set_total($offer['service_fee']);
        $fee->set_tax_status('none');
        $order->add_item($fee);
    }

    $order->set_billing_first_name($contact['name']);
    $order->set_billing_email($contact['email']);
    $order->set_billing_phone($contact['phone']);
    $order->set_billing_country('VN');
    $order->update_meta_data('_tvn_pnr', $hold['pnr']);
    $order->update_meta_data('_tvn_hold_expires', $hold['expires']);
    $order->update_meta_data('_tvn_offer', $offer);
    $order->update_meta_data('_tvn_passengers', $passengers);
    $order->update_meta_data('_tvn_net', $offer['net']);
    $order->update_meta_data('_tvn_service_fee', $offer['service_fee']);
    $order->calculate_totals(false);
    $order->add_order_note(sprintf('Giữ chỗ thành công, mã đặt chỗ %s, hạn %s.', $hold['pnr'], wp_date('H:i d/m/Y', $hold['expires'])));
    $order->save();

    as_schedule_single_action($hold['expires'], 'tvn_expire_hold', ['order_id' => $order->get_id()], 'tvn');
    return $order;
}

function tvn_hold_expired($order) {
    $exp = (int) $order->get_meta('_tvn_hold_expires');
    return $exp && time() > $exp;
}

// Hết hạn giữ chỗ: hủy đơn chưa thanh toán.
add_action('tvn_expire_hold', function ($order_id) {
    $order = wc_get_order($order_id);
    if ($order && $order->has_status('pending')) {
        $order->update_status('cancelled', 'Hết hạn giữ chỗ, đơn tự hủy.');
    }
});

// Không cho thanh toán khi đã quá hạn giữ chỗ (trang order-pay và cổng thanh toán).
add_filter('woocommerce_order_needs_payment', function ($needs, $order) {
    if ($needs && $order->get_meta('_tvn_pnr') && tvn_hold_expired($order)) return false;
    return $needs;
}, 10, 2);

// Đã thanh toán → xếp việc xuất vé (chạy nền, không chặn trang cảm ơn).
add_action('woocommerce_payment_complete', function ($order_id) {
    $order = wc_get_order($order_id);
    if ($order && $order->get_meta('_tvn_pnr')) {
        as_enqueue_async_action('tvn_issue_ticket', ['order_id' => $order_id], 'tvn');
    }
});

// Không để WooCommerce tự chuyển đơn ảo sang "completed" khi thanh toán: completed chỉ khi đã xuất vé.
add_filter('woocommerce_payment_complete_order_status', function ($status, $order_id, $order) {
    return ($order && $order->get_meta('_tvn_pnr')) ? 'processing' : $status;
}, 10, 3);

add_action('tvn_issue_ticket', 'tvn_issue_ticket');
function tvn_issue_ticket($order_id) {
    $order = wc_get_order($order_id);
    if (!$order || !$order->has_status('processing') || $order->get_meta('_tvn_tickets')) return;
    if (get_option('tvn_issue_enabled') !== 'yes') {
        $order->add_order_note('Công tắc xuất vé đang tắt: đơn chờ nhân viên xuất tay.');
        return;
    }
    // Khóa đơn giản chống chạy trùng (hai worker cùng lấy một đơn).
    // (transient không nguyên tử; bản thật cần khóa DB như SELECT ... FOR UPDATE ở bản Next.js)
    if (get_transient('tvn_issue_lock_' . $order_id)) return;
    set_transient('tvn_issue_lock_' . $order_id, 1, 5 * MINUTE_IN_SECONDS);

    $tickets = tvn_mock_issue($order->get_billing_email(), ($order->get_meta('_tvn_passengers') ?: []));
    delete_transient('tvn_issue_lock_' . $order_id);
    if (is_wp_error($tickets)) {
        $order->update_status('on-hold', 'Xuất vé lỗi: ' . $tickets->get_error_message());
        return;
    }
    $order->update_meta_data('_tvn_tickets', $tickets);
    $order->save();
    $order->update_status('completed', 'Đã xuất vé: ' . implode(', ', wp_list_pluck($tickets, 'number')));
}

// Thêm thông tin đặt chỗ vào email WooCommerce.
add_action('woocommerce_email_order_details', function ($order, $sent_to_admin, $plain_text) {
    if (!$order->get_meta('_tvn_pnr')) return;
    echo $plain_text ? tvn_booking_text($order) : tvn_booking_html($order);
}, 5, 3);

function tvn_booking_text($order) {
    $s = "Mã đặt chỗ: " . $order->get_meta('_tvn_pnr') . "\n";
    foreach ((array) ($order->get_meta('_tvn_offer')['legs'] ?? []) as $leg) $s .= tvn_leg_label($leg) . "\n";
    foreach (($order->get_meta('_tvn_tickets') ?: []) as $t) $s .= "Số vé {$t['number']}: {$t['name']}\n";
    return $s . "\n";
}

function tvn_booking_html($order) {
    $offer = $order->get_meta('_tvn_offer');
    ob_start(); ?>
    <div class="tvn-booking" style="margin-bottom:24px">
        <p style="font-size:18px">Mã đặt chỗ: <strong><?php echo esc_html($order->get_meta('_tvn_pnr')); ?></strong></p>
        <?php if ($order->has_status('pending')): ?>
            <p>Giữ chỗ đến <strong><?php echo esc_html(wp_date('H:i d/m/Y', (int) $order->get_meta('_tvn_hold_expires'))); ?></strong>. Quá hạn chưa thanh toán, chỗ sẽ bị hủy.</p>
        <?php endif; ?>
        <ul>
            <?php foreach ((array) ($offer['legs'] ?? []) as $leg): ?>
                <li><?php echo esc_html(tvn_leg_label($leg)); ?> · hạng <?php echo esc_html($leg['class']); ?> · xách tay <?php echo esc_html($leg['hand']); ?><?php echo $leg['checked'] ? ' · ký gửi ' . esc_html($leg['checked']) : ''; ?></li>
            <?php endforeach; ?>
        </ul>
        <table cellpadding="6" style="border-collapse:collapse;width:100%">
            <tr><th align="left">Hành khách</th><th align="left">Số vé</th></tr>
            <?php
            $tickets = ($order->get_meta('_tvn_tickets') ?: []);
            $by_name = [];
            foreach ($tickets as $t) $by_name[$t['name']] = $t['number'];
            foreach (($order->get_meta('_tvn_passengers') ?: []) as $p): ?>
                <tr><td><?php echo esc_html($p['name']); ?> (<?php echo esc_html(['adt' => 'Người lớn', 'chd' => 'Trẻ em', 'inf' => 'Em bé'][$p['type']] ?? ''); ?>)</td>
                    <td><?php echo esc_html($by_name[$p['name']] ?? ($p['type'] === 'inf' ? 'theo vé người lớn' : 'chưa xuất')); ?></td></tr>
            <?php endforeach; ?>
        </table>
    </div>
    <?php return ob_get_clean();
}

// Trang cảm ơn / xem đơn của WooCommerce: hiện thông tin đặt chỗ.
add_action('woocommerce_order_details_before_order_table', function ($order) {
    if ($order->get_meta('_tvn_pnr')) echo tvn_booking_html($order);
});
