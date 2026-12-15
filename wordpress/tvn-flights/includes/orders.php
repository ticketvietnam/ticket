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
 * Hạn mức giữ chỗ (như bản Next): mỗi email hoặc số điện thoại tối đa 2 đơn đang giữ và 6 lần giữ chỗ mỗi ngày.
 * Trả thông báo lỗi hoặc null.
 */
function tvn_hold_quota_error($email, $phone) {
    $active = get_option('tvn_hold_active_limit', 2);
    $daily = get_option('tvn_hold_daily_limit', 6);
    $since = time() - DAY_IN_SECONDS;
    $count_active = 0; $count_day = 0;
    foreach ([['billing_email' => $email], ['billing_phone' => $phone]] as $by) {
        $orders = wc_get_orders($by + ['limit' => 50, 'date_created' => '>' . $since, 'meta_key' => '_tvn_pnr', 'meta_compare' => 'EXISTS', 'return' => 'objects']);
        $count_day = max($count_day, count($orders));
        $count_active = max($count_active, count(array_filter($orders, fn($o) => $o->has_status('pending') && !tvn_hold_expired($o))));
    }
    if ($count_active >= $active) return "Bạn đang có $count_active đặt chỗ chờ thanh toán. Vui lòng thanh toán hoặc hủy bớt trước khi giữ chỗ mới.";
    if ($count_day >= $daily) return 'Bạn đã giữ chỗ quá nhiều lần trong 24 giờ. Vui lòng liên hệ tổng đài để được hỗ trợ.';
    return null;
}

/**
 * Giữ chỗ (Tripota book, autoIssue=false) + tạo đơn WooCommerce. Trả về WC_Order hoặc WP_Error.
 * $offer là bản đầy đủ trong transient (có 'secret').
 */
function tvn_create_hold_order($offer, $contact, $passengers) {
    if ($msg = tvn_hold_quota_error($contact['email'], $contact['phone'])) return new WP_Error('quota', $msg);
    try {
        $hold = tvn_tp_hold($offer, $contact, $passengers);
    } catch (TVN_Tripota_Error $e) {
        return new WP_Error('hold_failed', tvn_tp_public_message($e));
    }
    $mode = $offer['mode'] ?? 'mock';
    $system = $offer['secret']['system'] ?? ($offer['system'] ?? 'MOCK');
    $public = tvn_offer_public($offer);
    // Giá giữ chỗ thật là giá nhập cuối cùng; phí dịch vụ giữ nguyên theo chính sách đã báo khách.
    $net = (int) $hold['net'];
    $fee = (int) $offer['service_fee'];

    $order = wc_create_order(['status' => 'pending', 'customer_id' => get_current_user_id()]);
    if (is_wp_error($order)) {
        tvn_tp_cancel_quiet($mode, $system, $hold['pnr']);
        return $order;
    }

    $product = wc_get_product((int) get_option('tvn_ticket_product_id'));
    $item = new WC_Order_Item_Product();
    if ($product) $item->set_product($product);
    $route = implode(' / ', array_map('tvn_leg_label', $offer['legs']));
    $item->set_name('Vé máy bay ' . $route);
    $item->set_quantity(1);
    $item->set_subtotal($net);
    $item->set_total($net);
    $order->add_item($item);

    if ($fee > 0) {
        $f = new WC_Order_Item_Fee();
        $f->set_name('Phí dịch vụ');
        $f->set_amount($fee);
        $f->set_total($fee);
        $f->set_tax_status('none');
        $order->add_item($f);
    }

    $order->set_billing_first_name($contact['name']);
    $order->set_billing_email($contact['email']);
    $order->set_billing_phone($contact['phone']);
    $order->set_billing_country('VN');
    $order->update_meta_data('_tvn_pnr', $hold['pnr']);
    $order->update_meta_data('_tvn_mode', $mode);
    $order->update_meta_data('_tvn_system', $system);
    $order->update_meta_data('_tvn_hold_expires', $hold['expires']);
    $order->update_meta_data('_tvn_offer', $public);
    $order->update_meta_data('_tvn_passengers', $passengers);
    $order->update_meta_data('_tvn_net', $net);
    $order->update_meta_data('_tvn_service_fee', $fee);
    $order->update_meta_data('_tvn_fee_rule', $offer['fee_rule'] ?? '');
    $order->calculate_totals(false);
    $order->add_order_note(sprintf('Giữ chỗ thành công (%s, hệ %s), mã đặt chỗ %s, hạn %s.',
        $mode === 'live' ? 'Tripota thật' : 'dữ liệu mẫu', $system, $hold['pnr'], wp_date('H:i d/m/Y', $hold['expires'])));
    if ($net !== (int) $offer['net']) {
        $order->add_order_note(sprintf('Giá nhập khi giữ chỗ %s khác giá đã báo %s.', tvn_money($net), tvn_money($offer['net'])));
    }
    $order->save();

    // Hủy sớm 15 phút trước hạn của hãng để không thu tiền một chỗ sắp mất.
    $at = max(time() + 60, (int) $hold['expires'] - 15 * MINUTE_IN_SECONDS);
    if ($mode !== 'live') $at = max(time() + 60, (int) $hold['expires']);
    as_schedule_single_action($at, 'tvn_expire_hold', ['order_id' => $order->get_id()], 'tvn');
    if (function_exists('tvn_stat_bump')) tvn_stat_bump('hold');
    return $order;
}

function tvn_tp_cancel_quiet($mode, $system, $pnr) {
    if ($mode !== 'live') return;
    try {
        tvn_tp_call('cancelbooking', '/api/v1/flight/cancelbooking', ['system' => $system, 'bookingCode' => $pnr], $pnr);
    } catch (TVN_Tripota_Error $e) { /* đã ghi nhật ký */ }
}

/** Thời điểm cuối cùng còn được thanh toán: hạn giữ chỗ trừ 20 phút (đủ thời gian xuất vé). */
function tvn_pay_deadline($order) {
    $exp = (int) $order->get_meta('_tvn_hold_expires');
    if (!$exp) return 0;
    return $order->get_meta('_tvn_mode') === 'live' ? $exp - 20 * MINUTE_IN_SECONDS : $exp;
}

function tvn_hold_expired($order) {
    $d = tvn_pay_deadline($order);
    return $d && time() > $d;
}

/**
 * Hủy giữ chỗ: hủy trên hãng rồi hủy đơn. Hủy trên hãng lỗi thì thử lại sau 10 phút;
 * quá hạn giữ chỗ 1 giờ vẫn lỗi thì vẫn hủy đơn (hãng tự nhả chỗ) và ghi chú cho nhân viên.
 */
function tvn_cancel_hold($order, $reason) {
    if (!$order->has_status('pending')) return true;
    try {
        tvn_tp_cancel($order);
    } catch (TVN_Tripota_Error $e) {
        $exp = (int) $order->get_meta('_tvn_hold_expires');
        if (time() < $exp + HOUR_IN_SECONDS) {
            $order->add_order_note('Hủy giữ chỗ trên hãng lỗi: ' . $e->getMessage() . '. Sẽ thử lại sau 10 phút.');
            as_schedule_single_action(time() + 10 * MINUTE_IN_SECONDS, 'tvn_expire_hold', ['order_id' => $order->get_id()], 'tvn');
            return false;
        }
        $order->add_order_note('Không hủy được trên hãng sau 1 giờ (' . $e->getMessage() . '), hãng sẽ tự nhả chỗ khi hết hạn.');
    }
    $order->update_status('cancelled', $reason);
    return true;
}

// Hết hạn giữ chỗ: hủy đơn chưa thanh toán.
add_action('tvn_expire_hold', function ($order_id) {
    $order = wc_get_order($order_id);
    if ($order && $order->has_status('pending')) tvn_cancel_hold($order, 'Hết hạn giữ chỗ, đơn tự hủy.');
});

// Không cho thanh toán khi còn dưới 20 phút giữ chỗ (trang order-pay và cổng thanh toán).
add_filter('woocommerce_order_needs_payment', function ($needs, $order) {
    if ($needs && $order->get_meta('_tvn_pnr') && tvn_hold_expired($order)) return false;
    return $needs;
}, 10, 2);
add_action('woocommerce_before_pay_action', function ($order) {
    if ($order->get_meta('_tvn_pnr') && tvn_hold_expired($order)) {
        wc_add_notice('Đã quá hạn thanh toán của đặt chỗ này. Vui lòng tìm và đặt lại.', 'error');
        wp_safe_redirect(tvn_page_url('tvn_page_lookup'));
        exit;
    }
});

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

/**
 * Cổng xuất vé (chỉ cho đơn thật; đơn dữ liệu mẫu không trừ tiền nên luôn qua):
 * công tắc xuất vé, số đơn xuất tự động mỗi ngày, giá trị tối đa mỗi đơn. Nhân viên duyệt tay thì bỏ qua hạn mức.
 * Trả lý do chặn hoặc null.
 */
function tvn_issue_gate($order) {
    if ($order->get_meta('_tvn_mode') !== 'live') return null;
    if (get_option('tvn_issue_enabled') !== 'yes') return 'Công tắc xuất vé đang tắt.';
    if ($order->get_meta('_tvn_issue_approved')) return null;
    $max = (int) get_option('tvn_issue_max_amount', 10000000);
    if ($max > 0 && (float) $order->get_meta('_tvn_net') > $max) return 'Giá nhập vượt mức tối đa ' . tvn_money($max) . ' một đơn, cần nhân viên duyệt.';
    $limit = (int) get_option('tvn_issue_daily_limit', 5);
    $today = wp_date('Y-m-d');
    $issued = (int) get_option('tvn_issued_' . $today, 0);
    if ($limit > 0 && $issued >= $limit) return "Đã xuất tự động $issued/$limit đơn hôm nay, cần nhân viên duyệt.";
    return null;
}

add_action('tvn_issue_ticket', 'tvn_issue_ticket');
/**
 * Xuất vé: gọi issueticket (TRỪ TIỀN). Nhận đơn bằng khóa nguyên tử (add_option chỉ thành công một lần).
 * Lỗi chắc chắn → on-hold, nhân viên xử lý. Lỗi chưa rõ (mạng, 5xx) → không xuất lại, đối soát đọc trạng thái trên hãng.
 */
function tvn_issue_ticket($order_id) {
    $order = wc_get_order($order_id);
    if (!$order || !$order->has_status('processing') || $order->get_meta('_tvn_tickets')) return;
    if ($order->get_meta('_tvn_issue_state') === 'unknown') return; // chờ đối soát, không gọi lại
    if ($why = tvn_issue_gate($order)) {
        if ($order->get_meta('_tvn_issue_blocked') !== $why) {
            $order->update_meta_data('_tvn_issue_blocked', $why);
            $order->save();
            $order->add_order_note('Chưa xuất vé tự động: ' . $why . ' Đơn chờ nhân viên.');
        }
        return;
    }
    if (!add_option('tvn_issue_claim_' . $order_id, time(), '', false)) return; // đơn đang được xuất ở tiến trình khác
    try {
        if ($order->get_meta('_tvn_mode') === 'live') {
            $order->update_meta_data('_tvn_issue_state', 'issuing');
            $order->save();
            $tickets = tvn_tp_issue($order);
        } else {
            $tickets = tvn_mock_issue($order->get_billing_email(), ($order->get_meta('_tvn_passengers') ?: []));
            if (is_wp_error($tickets)) throw new TVN_Tripota_Error($tickets->get_error_message(), 'MOCK', 200);
        }
    } catch (TVN_Tripota_Error $e) {
        delete_option('tvn_issue_claim_' . $order_id);
        if ($e->definite()) {
            $order->update_meta_data('_tvn_issue_state', 'failed');
            $order->save();
            $order->update_status('on-hold', 'Xuất vé lỗi: ' . $e->getMessage());
        } else {
            $order->update_meta_data('_tvn_issue_state', 'unknown');
            $order->save();
            $order->update_status('on-hold', 'Xuất vé chưa rõ kết quả (' . $e->getMessage() . '). Hệ thống sẽ đọc lại trạng thái trên hãng, không tự xuất lại.');
        }
        return;
    }
    delete_option('tvn_issue_claim_' . $order_id);
    if ($order->get_meta('_tvn_mode') === 'live' && !$order->get_meta('_tvn_issue_approved')) {
        $k = 'tvn_issued_' . wp_date('Y-m-d');
        update_option($k, (int) get_option($k, 0) + 1, false);
    }
    tvn_mark_issued($order, $tickets);
}

function tvn_mark_issued($order, $tickets) {
    $order->update_meta_data('_tvn_tickets', $tickets);
    $order->update_meta_data('_tvn_issue_state', 'done');
    $order->delete_meta_data('_tvn_issue_blocked');
    $order->save();
    $order->update_status('completed', 'Đã xuất vé: ' . (implode(', ', wp_list_pluck($tickets, 'number')) ?: 'hãng chưa trả số vé'));
}

/**
 * Đối soát đơn xuất vé chưa rõ (15 phút một lần): chỉ đọc trạng thái trên hãng.
 * Có số vé → ghi nhận, hoàn tất đơn. Chưa có → để nguyên cho nhân viên, không xuất lại.
 */
add_action('tvn_recheck_issues', 'tvn_recheck_issues');
function tvn_recheck_issues() {
    $orders = wc_get_orders(['limit' => 20, 'status' => ['on-hold'], 'meta_key' => '_tvn_issue_state', 'meta_value' => 'unknown']);
    foreach ($orders as $order) tvn_recheck_order($order);
}

function tvn_recheck_order($order) {
    try {
        $r = tvn_tp_retrieve($order);
    } catch (TVN_Tripota_Error $e) {
        return 'Không đọc được trạng thái trên hãng: ' . $e->getMessage();
    }
    if ($r['tickets']) {
        $order->add_order_note('Đối soát: hãng đã xuất vé.');
        tvn_mark_issued($order, $r['tickets']);
        return 'Hãng đã xuất vé, đơn đã hoàn tất.';
    }
    $msg = 'Trạng thái trên hãng: ' . ($r['status'] ?: 'không rõ') . ', chưa có số vé.';
    if ($order->get_meta('_tvn_recheck_last') !== $msg) {
        $order->update_meta_data('_tvn_recheck_last', $msg);
        $order->save();
        $order->add_order_note('Đối soát: ' . $msg);
    }
    return $msg;
}

// Lịch chạy nền: đối soát 15 phút, thử lại các đơn bị chặn bởi hạn mức khi sang ngày mới (mỗi giờ).
add_action('init', function () {
    if (!function_exists('as_has_scheduled_action')) return;
    if (!as_has_scheduled_action('tvn_recheck_issues', [], 'tvn')) as_schedule_recurring_action(time() + 300, 15 * MINUTE_IN_SECONDS, 'tvn_recheck_issues', [], 'tvn');
    if (!as_has_scheduled_action('tvn_retry_blocked', [], 'tvn')) as_schedule_recurring_action(time() + 600, HOUR_IN_SECONDS, 'tvn_retry_blocked', [], 'tvn');
});
add_action('tvn_retry_blocked', function () {
    $orders = wc_get_orders(['limit' => 20, 'status' => ['processing'], 'meta_key' => '_tvn_issue_blocked', 'meta_compare' => 'EXISTS']);
    foreach ($orders as $o) tvn_issue_ticket($o->get_id());
});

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
            <p>Thanh toán trước <strong><?php echo esc_html(wp_date('H:i d/m/Y', tvn_pay_deadline($order))); ?></strong>. Quá hạn chưa thanh toán, chỗ sẽ bị hủy.</p>
        <?php endif; ?>
        <ul>
            <?php foreach ((array) ($offer['legs'] ?? []) as $leg): ?>
                <li><?php echo esc_html(tvn_leg_label($leg) . ' · ' . tvn_cabin_label($leg['class']) . ' (hạng ' . $leg['class'] . ')'); ?> · xách tay <?php echo esc_html($leg['hand']); ?><?php echo $leg['checked'] ? ' · ký gửi ' . esc_html($leg['checked']) : ''; ?></li>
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
