<?php
/**
 * Thông báo: cảnh báo nội bộ qua Telegram, email nhắc trước giờ bay (kèm link làm thủ tục),
 * mặt vé in được. Chép từ src/lib/email/reminders.ts, src/lib/flights/airlines.ts, ETicket.tsx của bản Next.js.
 *
 * Telegram: hằng TVN_TELEGRAM_BOT_TOKEN, TVN_TELEGRAM_CHAT_ID trong wp-config.php. Thiếu thì chỉ ghi nhật ký.
 */
if (!defined('ABSPATH')) exit;

/** Cảnh báo cho nhân viên (Telegram + nhật ký WooCommerce nguồn tvn-alert). Gộp trùng trong 10 phút. */
function tvn_alert($text) {
    if (function_exists('wc_get_logger')) wc_get_logger()->warning($text, ['source' => 'tvn-alert']);
    $key = 'tvn_alert_' . md5($text);
    if (get_transient($key)) return;
    set_transient($key, 1, 10 * MINUTE_IN_SECONDS);
    $token = tvn_const('TVN_TELEGRAM_BOT_TOKEN'); $chat = tvn_const('TVN_TELEGRAM_CHAT_ID');
    if ($token === '' || $chat === '') return;
    wp_remote_post("https://api.telegram.org/bot$token/sendMessage", [
        'timeout' => 8, 'blocking' => false,
        'body' => ['chat_id' => $chat, 'text' => '[' . wp_parse_url(home_url(), PHP_URL_HOST) . '] ' . $text, 'disable_web_page_preview' => 'true'],
    ]);
}

// Cảnh báo các sự kiện cần người xử lý.
add_action('woocommerce_order_status_on-hold', function ($id, $order) {
    if ($order->get_meta('_tvn_pnr')) tvn_alert(sprintf('Đơn #%d (PNR %s) chuyển sang chờ xử lý: %s', $id, $order->get_meta('_tvn_pnr'),
        ['failed' => 'xuất vé lỗi', 'unknown' => 'xuất vé chưa rõ kết quả'][$order->get_meta('_tvn_issue_state')] ?? 'xem ghi chú đơn'));
}, 10, 2);

// ---------------- Link làm thủ tục trực tuyến ----------------

function tvn_checkin_url($carrier) {
    $map = [ // kiểm 15/12/2026
        'VN' => 'https://www.vietnamairlines.com/vn/vi/travel-information/check-in/online-check-in',
        'BL' => 'https://www.vietnamairlines.com/vn/vi/travel-information/check-in/online-check-in',
        'VJ' => 'https://www.vietjetair.com/en/checkin',
        'QH' => 'https://www.bambooairways.com/vn-en/web-check-in/',
        'VU' => 'https://www.vietravelairlines.com/',
    ];
    return $map[strtoupper((string) $carrier)] ?? null;
}

// ---------------- Nhắc trước giờ bay ----------------

const TVN_REMIND_MIN_H = 3;
const TVN_REMIND_MAX_H = 26;

add_action('init', function () {
    if (function_exists('as_has_scheduled_action') && !as_has_scheduled_action('tvn_remind_departures', [], 'tvn')) {
        as_schedule_recurring_action(time() + 120, 30 * MINUTE_IN_SECONDS, 'tvn_remind_departures', [], 'tvn');
    }
});

/** Mỗi chặng của đơn đã xuất vé gửi một email khi giờ cất cánh còn 3–26 giờ (giờ VN). Trả số email đã gửi. */
add_action('tvn_remind_departures', 'tvn_remind_departures');
function tvn_remind_departures($now = null) {
    $now = $now ?: time();
    $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
    $from = wp_date('Y-m-d\TH:i:s', $now + TVN_REMIND_MIN_H * HOUR_IN_SECONDS, $tz);
    $to = wp_date('Y-m-d\TH:i:s', $now + TVN_REMIND_MAX_H * HOUR_IN_SECONDS, $tz);
    $sent = 0;
    $orders = wc_get_orders(['limit' => 200, 'status' => ['completed'], 'meta_key' => '_tvn_pnr', 'meta_compare' => 'EXISTS', 'date_created' => '>' . ($now - 366 * DAY_IN_SECONDS)]);
    foreach ($orders as $order) {
        $done = (array) ($order->get_meta('_tvn_reminded') ?: []);
        foreach ((array) ($order->get_meta('_tvn_offer')['legs'] ?? []) as $i => $leg) {
            if (in_array($i, $done, true) || $leg['start'] < $from || $leg['start'] > $to) continue;
            if (tvn_send_reminder($order, $leg)) { $done[] = $i; $sent++; }
        }
        if ($done !== (array) ($order->get_meta('_tvn_reminded') ?: [])) { $order->update_meta_data('_tvn_reminded', $done); $order->save(); }
    }
    return $sent;
}

function tvn_send_reminder($order, $leg) {
    $ap = tvn_airports();
    $day = substr($leg['start'], 8, 2) . '/' . substr($leg['start'], 5, 2);
    $subject = sprintf('Nhắc chuyến bay %s lúc %s ngày %s (mã đặt chỗ %s)', $leg['flight'], substr($leg['start'], 11, 5), $day, $order->get_meta('_tvn_pnr'));
    $checkin = tvn_checkin_url($leg['carrier']);
    $body = '<p>Chuyến bay của bạn sắp khởi hành. Vui lòng làm thủ tục trực tuyến nếu hãng cho phép và có mặt tại sân bay sớm.</p>'
        . '<h3>Chuyến bay</h3><ul>'
        . '<li>' . esc_html(sprintf('%s: %s ngày %s, %s → %s (giờ địa phương)', $leg['flight'], substr($leg['start'], 11, 5), $day, $ap[$leg['from']][0] ?? $leg['from'], $ap[$leg['to']][0] ?? $leg['to'])) . '</li>'
        . '<li>' . esc_html('Hành lý xách tay ' . ($leg['hand'] ?: 'theo quy định hãng') . ', ký gửi ' . ($leg['checked'] ?: 'không có')) . '</li></ul>'
        . '<h3>Làm thủ tục trực tuyến</h3><p>' . ($checkin ? '<a href="' . esc_url($checkin) . '">' . esc_html($checkin) . '</a>' : 'Làm thủ tục tại quầy của hãng.') . '</p>'
        . '<h3>Lưu ý</h3><ul><li>Mang giấy tờ tùy thân (CCCD, hộ chiếu) khớp với tên trên vé.</li>'
        . '<li>Có mặt tại sân bay trước giờ bay ít nhất 90 phút (nội địa) hoặc 3 giờ (quốc tế).</li></ul>'
        . '<p><a href="' . esc_url(tvn_eticket_url($order)) . '">Xem và in mặt vé</a></p>';
    $mailer = WC()->mailer();
    $ok = $mailer->send($order->get_billing_email(), $subject, $mailer->wrap_message('Nhắc chuyến bay', $body), "Content-Type: text/html\r\n");
    if ($ok) $order->add_order_note('Đã gửi email nhắc chuyến ' . $leg['flight'] . '.');
    return $ok;
}

// ---------------- Mặt vé ----------------

/** Link mặt vé cho khách (khóa đơn WooCommerce làm mã bí mật). */
function tvn_eticket_url($order) {
    return add_query_arg(['tvn_ve' => $order->get_id(), 'k' => $order->get_order_key()], home_url('/'));
}

add_action('template_redirect', function () {
    if (empty($_GET['tvn_ve'])) return;
    $order = wc_get_order(absint($_GET['tvn_ve']));
    $staff = current_user_can('edit_shop_orders');
    if (!$order || !$order->get_meta('_tvn_pnr') || (!$staff && !hash_equals($order->get_order_key(), (string) ($_GET['k'] ?? '')))) {
        status_header(404); wp_die('Không tìm thấy vé.', 404);
    }
    nocache_headers();
    header('X-Robots-Tag: noindex');
    echo tvn_eticket_html($order, $staff && !empty($_GET['gia']));
    exit;
});

function tvn_eticket_html($order, $show_price = false) {
    $offer = $order->get_meta('_tvn_offer'); $ap = tvn_airports(); $al = tvn_airlines();
    $tickets = (array) ($order->get_meta('_tvn_tickets') ?: []);
    $by = []; foreach ($tickets as $t) $by[$t['name']] = $t['number'];
    $biz = get_option('blogname');
    ob_start(); ?>
<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vé điện tử <?php echo esc_html($order->get_meta('_tvn_pnr')); ?></title>
<style>
body{font:14px/1.55 'Be Vietnam Pro',system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f172a;background:#f8fafc;margin:0;padding:24px 16px}
.t{max-width:820px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden}
.hd{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:20px 24px;background:#234b7d;color:#fff}
.logo{font-size:22px;font-weight:700;letter-spacing:-.03em}.logo b{color:#5eead4}
.hd small{display:block;opacity:.8;font-size:12px}
.pnr{text-align:right}.pnr b{display:block;font-size:30px;letter-spacing:3px;line-height:1.1}
.st{padding:10px 24px;font-weight:600;font-size:13px}.st.ok{background:#ecfdf5;color:#0f766e}.st.no{background:#fff7ed;color:#b45309}
.bd{padding:8px 24px 24px}h2{font-size:15px;margin:20px 0 8px;color:#234b7d;text-transform:uppercase;letter-spacing:.05em}
table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #e2e8f0;padding:10px 8px;text-align:left;vertical-align:top}th{font-size:12px;color:#64748b;font-weight:600}
.big{font-size:18px;font-weight:700}.muted{color:#64748b;font-size:12px}
.ft{padding:16px 24px;border-top:1px dashed #cbd5e1;font-size:12px;color:#64748b}
.btn{display:inline-block;margin:16px 0 0;padding:10px 22px;border-radius:999px;background:#234b7d;color:#fff;text-decoration:none;font-weight:600}
@media print{body{background:#fff;padding:0}.t{border:0}.btn{display:none}.hd{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="t">
<div class="hd"><div><div class="logo">ticket<b>vietnam</b></div><small>Vé điện tử · E-ticket</small></div>
<div class="pnr"><small>Mã đặt chỗ</small><b><?php echo esc_html($order->get_meta('_tvn_pnr')); ?></b></div></div>
<?php $issued = $order->has_status('completed'); ?>
<div class="st <?php echo $issued ? 'ok' : 'no'; ?>"><?php echo esc_html($issued ? 'Đã xuất vé' : 'Chưa xuất vé, chưa dùng để lên máy bay'); ?></div>
<div class="bd">
<h2>Hành trình</h2><table><tr><th>Chuyến</th><th>Khởi hành</th><th>Đến</th><th>Hạng vé, hành lý</th></tr>
<?php foreach ((array) ($offer['legs'] ?? []) as $leg): $c = tvn_checkin_url($leg['carrier']); ?>
<tr><td><strong><?php echo esc_html($leg['flight']); ?></strong><br><span class="muted"><?php echo esc_html($al[$leg['carrier']] ?? $leg['carrier']); ?></span></td>
<td><span class="big"><?php echo esc_html(substr($leg['start'], 11, 5)); ?></span> <?php echo esc_html(date('d/m/Y', strtotime($leg['start']))); ?><br><?php echo esc_html(($ap[$leg['from']][0] ?? $leg['from']) . ' (' . $leg['from'] . ')'); ?></td>
<td><span class="big"><?php echo esc_html(substr($leg['end'], 11, 5)); ?></span> <?php echo esc_html(date('d/m/Y', strtotime($leg['end']))); ?><br><?php echo esc_html(($ap[$leg['to']][0] ?? $leg['to']) . ' (' . $leg['to'] . ')'); ?></td>
<td><?php echo esc_html(tvn_cabin_label($leg['class']) . ' (hạng ' . $leg['class'] . ')'); ?><br>Xách tay <?php echo esc_html($leg['hand'] ?: 'theo hãng'); ?>, ký gửi <?php echo esc_html($leg['checked'] ?: 'không'); ?><?php if ($c): ?><br><a href="<?php echo esc_url($c); ?>">Làm thủ tục trực tuyến</a><?php endif; ?></td></tr>
<?php endforeach; ?></table>
<h2>Hành khách</h2><table><tr><th>Họ tên</th><th>Loại</th><th>Số vé</th></tr>
<?php foreach ((array) ($order->get_meta('_tvn_passengers') ?: []) as $p): ?>
<tr><td><?php echo esc_html($p['name']); ?></td><td><?php echo esc_html(['adt' => 'Người lớn', 'chd' => 'Trẻ em', 'inf' => 'Em bé'][$p['type']] ?? ''); ?></td><td><?php echo esc_html($by[$p['name']] ?? ($p['type'] === 'inf' ? 'theo vé người lớn' : 'chưa xuất')); ?></td></tr>
<?php endforeach; ?></table>
<?php if ($show_price): ?><p>Tổng thanh toán: <strong><?php echo esc_html(tvn_money($order->get_total())); ?></strong> (gồm phí dịch vụ <?php echo esc_html(tvn_money($order->get_meta('_tvn_service_fee'))); ?>)</p><?php endif; ?>
<p class="muted">Mang giấy tờ tùy thân khớp tên trên vé. Có mặt tại sân bay trước giờ bay ít nhất 90 phút (nội địa) hoặc 3 giờ (quốc tế). Giờ ghi trên vé là giờ địa phương.</p>
<a class="btn" href="javascript:print()">In vé</a>
</div>
<div class="ft"><?php echo esc_html(tvn_business('legal_name') ?: $biz); ?><?php foreach (['phone' => 'Hotline', 'email' => 'Email'] as $k => $lb) if (tvn_business($k)) echo ' · ' . esc_html($lb . ': ' . tvn_business($k)); ?></div>
</div></body></html>
    <?php return ob_get_clean();
}

// Link mặt vé trong email và trang đơn đã xuất.
add_action('woocommerce_email_order_details', function ($order, $sent_to_admin, $plain) {
    if (!$order->get_meta('_tvn_pnr') || !$order->has_status('completed')) return;
    echo $plain ? 'Mặt vé: ' . tvn_eticket_url($order) . "\n" : '<p><a href="' . esc_url(tvn_eticket_url($order)) . '">Xem và in mặt vé</a></p>';
}, 6, 3);
add_action('woocommerce_order_details_before_order_table', function ($order) {
    if ($order->get_meta('_tvn_pnr') && $order->has_status('completed')) echo '<p><a class="tvn-btn" href="' . esc_url(tvn_eticket_url($order)) . '" target="_blank">Xem và in mặt vé</a></p>';
}, 11);
