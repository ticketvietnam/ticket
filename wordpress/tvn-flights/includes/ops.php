<?php
/**
 * Vận hành, chép từ các trang /quan-tri của bản Next.js:
 *   vai trò Kế toán/CSKH, việc cần xử lý hôm nay, yêu cầu đổi/hoàn, đối soát + CSV,
 *   số liệu tìm/giữ/xuất theo ngày, hóa đơn điện tử (thu thông tin, ghi số hóa đơn tay), nhật ký thao tác.
 *
 * Quyền (như ma trận roles.ts): tvn_ops (thao tác đơn), tvn_requests (đổi/hoàn), tvn_finance (số liệu, đối soát,
 * hóa đơn, CSV), tvn_system (công tắc, phí, hạn mức). Thao tác tiền (duyệt xuất vé, phí) cần tvn_system.
 */
if (!defined('ABSPATH')) exit;

const TVN_CAPS = ['tvn_ops', 'tvn_requests', 'tvn_finance', 'tvn_system'];

/** Tạo/cập nhật vai trò. Gọi khi kích hoạt và khi đổi phiên bản. */
function tvn_install_roles() {
    foreach (['administrator', 'shop_manager'] as $r) {
        $role = get_role($r);
        if ($role) foreach (TVN_CAPS as $c) $role->add_cap($c);
    }
    remove_role('tvn_accountant'); remove_role('tvn_support');
    add_role('tvn_accountant', 'Kế toán', ['read' => true, 'edit_shop_orders' => true, 'read_shop_order' => true, 'view_woocommerce_reports' => true, 'tvn_finance' => true]);
    add_role('tvn_support', 'CSKH', ['read' => true, 'edit_shop_orders' => true, 'read_shop_order' => true, 'tvn_requests' => true]);
}
add_action('admin_init', function () {
    if (get_option('tvn_roles_version') !== '1') { tvn_install_roles(); update_option('tvn_roles_version', '1'); }
});
// Kế toán và CSKH vào được màn hình đơn WooCommerce.
add_filter('woocommerce_prevent_admin_access', function ($prevent) {
    return current_user_can('tvn_finance') || current_user_can('tvn_requests') ? false : $prevent;
});

// ---------------- Nhật ký thao tác ----------------

function tvn_audit($action, $detail = '') {
    $log = get_option('tvn_audit', []);
    if (!is_array($log)) $log = [];
    $u = wp_get_current_user();
    array_unshift($log, ['t' => time(), 'u' => $u && $u->ID ? $u->user_login : 'hệ thống', 'a' => $action, 'd' => mb_substr((string) $detail, 0, 300)]);
    update_option('tvn_audit', array_slice($log, 0, 500), false);
}
add_action('updated_option', function ($name, $old, $new) {
    if (str_starts_with($name, 'tvn_') && !in_array($name, ['tvn_audit', 'tvn_stats', 'tvn_roles_version'], true) && !str_starts_with($name, 'tvn_issued_') && !str_starts_with($name, 'tvn_issue_claim_')) {
        tvn_audit('Đổi cài đặt ' . $name, is_scalar($new) ? "$old → $new" : 'cập nhật');
    }
}, 10, 3);
foreach (['tvn_issue', 'tvn_recheck', 'tvn_cancel', 'tvn_req_update', 'tvn_invoice_save'] as $a) {
    add_action('admin_post_' . $a, function () use ($a) {
        // Chỉ ghi nhật ký thao tác của nhân viên có quyền (khách lạ gọi thẳng URL không làm rác nhật ký).
        foreach (['tvn_ops', 'tvn_finance', 'tvn_requests', 'tvn_system'] as $c) if (current_user_can($c)) { tvn_audit($a, 'đơn #' . absint($_REQUEST['order_id'] ?? 0)); return; }
    }, 1);
}

// ---------------- Số liệu ----------------

/** Tăng bộ đếm theo ngày (giờ VN): search, hold, paid, issued; lưu 400 ngày. */
function tvn_stat_bump($k, $n = 1) {
    $s = get_option('tvn_stats', []);
    if (!is_array($s)) $s = [];
    $d = wp_date('Y-m-d');
    $s[$d][$k] = ($s[$d][$k] ?? 0) + $n;
    if (count($s) > 400) { ksort($s); $s = array_slice($s, -400, null, true); }
    update_option('tvn_stats', $s, false);
}
add_action('tvn_after_search', fn() => tvn_stat_bump('search'));
add_action('woocommerce_order_status_processing', function ($id, $order) { if ($order->get_meta('_tvn_pnr')) tvn_stat_bump('paid'); }, 10, 2);
add_action('woocommerce_order_status_completed', function ($id, $order) { if ($order->get_meta('_tvn_pnr')) tvn_stat_bump('issued'); }, 10, 2);

// ---------------- Yêu cầu đổi/hoàn (khách gửi từ trang tra cứu) ----------------

const TVN_REQ_TYPES = ['doi' => 'Đổi chuyến/ngày bay', 'hoan' => 'Hoàn vé', 'sua' => 'Sửa thông tin hành khách', 'khac' => 'Khác'];
const TVN_REQ_STATUS = ['open' => 'Mới', 'quoted' => 'Đã báo phí', 'done' => 'Hoàn tất', 'rejected' => 'Từ chối'];

function tvn_add_request($order, $type, $note) {
    $reqs = (array) ($order->get_meta('_tvn_requests') ?: []);
    $reqs[] = ['id' => bin2hex(random_bytes(4)), 'type' => $type, 'note' => $note, 'at' => time(), 'status' => 'open', 'reply' => ''];
    $order->update_meta_data('_tvn_requests', $reqs);
    $order->update_meta_data('_tvn_request_open', 1);
    $order->save();
    $order->add_order_note('Khách gửi yêu cầu: ' . TVN_REQ_TYPES[$type] . ($note ? ' – ' . $note : ''));
    tvn_alert(sprintf('Yêu cầu %s cho đơn #%d (PNR %s)', mb_strtolower(TVN_REQ_TYPES[$type]), $order->get_id(), $order->get_meta('_tvn_pnr')));
}

/** Khối yêu cầu hiển thị trong trang tra cứu (đơn đã thanh toán/xuất vé). */
function tvn_lookup_requests_html($order, $pnr, $email) {
    if (!$order->has_status(['processing', 'completed', 'on-hold'])) return '';
    $h = '';
    foreach ((array) ($order->get_meta('_tvn_requests') ?: []) as $r) {
        $h .= '<li>' . esc_html(TVN_REQ_TYPES[$r['type']] . ' · ' . wp_date('H:i d/m/Y', $r['at']) . ' · ' . TVN_REQ_STATUS[$r['status']]) . ($r['reply'] ? '<br><span class="tvn-muted">' . esc_html($r['reply']) . '</span>' : '') . '</li>';
    }
    $opts = '';
    foreach (TVN_REQ_TYPES as $k => $l) $opts .= '<option value="' . esc_attr($k) . '">' . esc_html($l) . '</option>';
    return '<div class="tvn-card"><h3>Yêu cầu đổi/hoàn</h3>' . ($h ? "<ul>$h</ul>" : '')
        . '<form method="post" class="tvn-form">' . wp_nonce_field('tvn_req_' . $order->get_id(), '_tvnreq', true, false)
        . '<input type="hidden" name="pnr" value="' . esc_attr($pnr) . '"><input type="hidden" name="email" value="' . esc_attr($email) . '">'
        . '<label>Loại yêu cầu<select name="req_type">' . $opts . '</select></label>'
        . '<label>Nội dung<textarea name="req_note" rows="3" maxlength="1000" placeholder="Ví dụ: muốn đổi sang chuyến tối cùng ngày"></textarea></label>'
        . '<button type="submit" name="tvn_req" value="1">Gửi yêu cầu</button>'
        . '<p class="tvn-muted tvn-small">Nhân viên sẽ báo phí đổi/hoàn theo điều kiện vé qua email trước khi thực hiện. Gửi yêu cầu chưa phát sinh phí.</p></form></div>';
}

/** Xử lý gửi yêu cầu (gọi trong shortcode tra cứu). Trả thông báo hoặc ''. */
function tvn_lookup_handle_request($order) {
    if (empty($_POST['tvn_req']) || !wp_verify_nonce($_POST['_tvnreq'] ?? '', 'tvn_req_' . $order->get_id())) return '';
    $type = sanitize_key($_POST['req_type'] ?? '');
    if (!isset(TVN_REQ_TYPES[$type])) return 'Chọn loại yêu cầu.';
    $open = array_filter((array) ($order->get_meta('_tvn_requests') ?: []), fn($r) => in_array($r['status'], ['open', 'quoted'], true));
    if (count($open) >= 3) return 'Đơn đang có yêu cầu chờ xử lý, vui lòng chờ nhân viên phản hồi.';
    tvn_add_request($order, $type, sanitize_textarea_field(wp_unslash($_POST['req_note'] ?? '')));
    return 'Đã gửi yêu cầu. Nhân viên sẽ liên hệ qua email.';
}

// ---------------- Hóa đơn điện tử: thu thông tin khi đặt ----------------

/** Thông tin xuất hóa đơn công ty (tùy chọn) từ form liên hệ. Trả [dữ liệu|null, lỗi]. */
function tvn_validate_invoice($raw) {
    if (empty($raw['hd'])) return [null, []];
    $inv = [
        'mst' => preg_replace('/[^0-9-]/', '', (string) ($raw['mst'] ?? '')),
        'ten' => trim(sanitize_text_field(wp_unslash($raw['cty'] ?? ''))),
        'dc' => trim(sanitize_text_field(wp_unslash($raw['dc'] ?? ''))),
        'em' => sanitize_email(wp_unslash($raw['hdem'] ?? '')),
    ];
    $err = [];
    if (!preg_match('/^\d{10}(-\d{3})?$/', $inv['mst'])) $err['contact-mst'] = 'Mã số thuế gồm 10 số (hoặc 10 số-3 số với chi nhánh).';
    if (mb_strlen($inv['ten']) < 3) $err['contact-cty'] = 'Nhập tên đơn vị.';
    if (mb_strlen($inv['dc']) < 5) $err['contact-dc'] = 'Nhập địa chỉ đơn vị.';
    if ($inv['em'] !== '' && !is_email($inv['em'])) $err['contact-hdem'] = 'Email nhận hóa đơn không hợp lệ.';
    return [$inv, $err];
}

// ---------------- Trang quản trị ----------------

add_action('admin_menu', function () {
    add_menu_page('Vận hành vé', 'Vận hành vé', 'edit_shop_orders', 'tvn-ops', 'tvn_page_today', 'dashicons-airplane', 56);
    add_submenu_page('tvn-ops', 'Việc hôm nay', 'Việc hôm nay', 'edit_shop_orders', 'tvn-ops', 'tvn_page_today');
    add_submenu_page('tvn-ops', 'Yêu cầu đổi/hoàn', 'Yêu cầu đổi/hoàn', 'tvn_requests', 'tvn-requests', 'tvn_page_requests');
    add_submenu_page('tvn-ops', 'Đối soát', 'Đối soát', 'tvn_finance', 'tvn-reconcile', 'tvn_page_reconcile');
    add_submenu_page('tvn-ops', 'Số liệu', 'Số liệu', 'tvn_finance', 'tvn-stats', 'tvn_page_stats');
    add_submenu_page('tvn-ops', 'Hóa đơn', 'Hóa đơn', 'tvn_finance', 'tvn-invoices', 'tvn_page_invoices');
    add_submenu_page('tvn-ops', 'Nhật ký', 'Nhật ký', 'tvn_system', 'tvn-audit', 'tvn_page_audit');
});

function tvn_order_link($o) {
    return sprintf('<a href="%s">#%d %s</a>', esc_url($o->get_edit_order_url()), $o->get_id(), esc_html($o->get_meta('_tvn_pnr')));
}
function tvn_route_of($o) {
    return esc_html(implode(' / ', array_map(fn($l) => $l['from'] . '-' . $l['to'], (array) ($o->get_meta('_tvn_offer')['legs'] ?? []))));
}
function tvn_tvn_orders($args) {
    return wc_get_orders($args + ['limit' => 200, 'meta_key' => '_tvn_pnr', 'meta_compare' => 'EXISTS']);
}

/** Đơn bất thường (như reconcile.ts): đã trả tiền chưa có vé quá 30 phút, xuất chưa rõ, tiền về sau hủy, sai số tiền. */
function tvn_anomalies() {
    $out = [];
    foreach (tvn_tvn_orders(['status' => ['processing', 'on-hold']]) as $o) {
        $paid = (int) $o->get_meta('_tvn_paid_at') ?: ($o->get_date_paid() ? $o->get_date_paid()->getTimestamp() : 0);
        if ($o->get_meta('_tvn_refund_due')) $out[] = [$o, 'Tiền về sau khi hủy giữ chỗ: cần hoàn tiền'];
        elseif ($o->get_meta('_tvn_issue_state') === 'unknown') $out[] = [$o, 'Xuất vé chưa rõ kết quả: kiểm tra trên hãng'];
        elseif ($o->get_meta('_tvn_issue_state') === 'failed') $out[] = [$o, 'Xuất vé lỗi'];
        elseif ($o->has_status('processing') && $paid && time() - $paid > 30 * MINUTE_IN_SECONDS) $out[] = [$o, 'Đã thanh toán hơn 30 phút chưa có vé' . ($o->get_meta('_tvn_issue_blocked') ? ' (' . $o->get_meta('_tvn_issue_blocked') . ')' : '')];
    }
    return $out;
}

function tvn_page_today() {
    $now = time();
    $holds = array_filter(tvn_tvn_orders(['status' => ['pending']]), fn($o) => !tvn_hold_expired($o) && tvn_pay_deadline($o) - $now < 6 * HOUR_IN_SECONDS);
    $requests = tvn_tvn_orders(['meta_key' => '_tvn_request_open', 'meta_value' => '1']);
    $tz = new DateTimeZone('Asia/Ho_Chi_Minh');
    $from = wp_date('Y-m-d\TH:i', $now, $tz); $to = wp_date('Y-m-d\TH:i', $now + 2 * DAY_IN_SECONDS, $tz);
    $departing = array_filter(tvn_tvn_orders(['status' => ['completed'], 'date_created' => '>' . ($now - 366 * DAY_IN_SECONDS)]), function ($o) use ($from, $to) {
        foreach ((array) ($o->get_meta('_tvn_offer')['legs'] ?? []) as $l) if ($l['start'] >= $from && $l['start'] <= $to) return true;
        return false;
    });
    $limit = (int) get_option('tvn_issue_daily_limit', 5); $issued = (int) get_option('tvn_issued_' . wp_date('Y-m-d'), 0);
    $block = function ($title, $rows, $fmt) {
        echo '<div class="card" style="max-width:none"><h2>' . esc_html($title) . ' <span class="count">(' . count($rows) . ')</span></h2>';
        if (!$rows) echo '<p>Không có.</p>'; else { echo '<ul>'; foreach (array_slice($rows, 0, 20) as $r) echo '<li>' . $fmt($r) . '</li>'; echo '</ul>'; }
        echo '</div>';
    };
    echo '<div class="wrap"><h1>Việc cần xử lý hôm nay</h1>';
    printf('<p>Chế độ: <strong>%s</strong> · Tự xuất vé thật: <strong>%s</strong> · Hôm nay đã tự xuất %d/%s · Thanh toán thật: <strong>%s</strong></p>',
        tvn_tp_mode() === 'live' ? 'Tripota thật' : 'Dữ liệu mẫu', get_option('tvn_issue_enabled') === 'yes' ? 'bật' : 'tắt', $issued, $limit ?: '∞', get_option('tvn_payment_live') === 'yes' ? 'bật' : 'tắt');
    $block('Bất thường cần xử lý', tvn_anomalies(), fn($r) => tvn_order_link($r[0]) . ' · ' . esc_html($r[1]));
    $block('Giữ chỗ sắp hết hạn (6 giờ), chưa thanh toán', array_values($holds), fn($o) => tvn_order_link($o) . ' · ' . esc_html($o->get_billing_first_name() . ' · ' . $o->get_billing_phone()) . ' · hạn ' . esc_html(wp_date('H:i d/m', tvn_pay_deadline($o))));
    if (current_user_can('tvn_requests')) $block('Yêu cầu đổi/hoàn đang chờ', $requests, fn($o) => tvn_order_link($o) . ' · <a href="' . esc_url(admin_url('admin.php?page=tvn-requests')) . '">xử lý</a>');
    $block('Chuyến bay trong 48 giờ tới', array_values($departing), fn($o) => tvn_order_link($o) . ' · ' . tvn_route_of($o) . ' · ' . esc_html($o->get_billing_first_name()));
    echo '</div>';
}

add_action('admin_post_tvn_req_update', function () {
    $id = absint($_POST['order_id'] ?? 0);
    if (!current_user_can('tvn_requests') || !wp_verify_nonce($_POST['_wpnonce'] ?? '', 'tvn_req_update_' . $id)) wp_die('Không có quyền.');
    $order = wc_get_order($id);
    $rid = sanitize_key($_POST['rid'] ?? ''); $status = sanitize_key($_POST['status'] ?? ''); $reply = sanitize_textarea_field(wp_unslash($_POST['reply'] ?? ''));
    if (!$order || !isset(TVN_REQ_STATUS[$status])) wp_die('Dữ liệu không hợp lệ.');
    $reqs = (array) ($order->get_meta('_tvn_requests') ?: []);
    foreach ($reqs as &$r) if ($r['id'] === $rid) { $r['status'] = $status; $r['reply'] = $reply; $r['by'] = wp_get_current_user()->user_login; }
    unset($r);
    $open = array_filter($reqs, fn($r) => in_array($r['status'], ['open', 'quoted'], true));
    $order->update_meta_data('_tvn_requests', $reqs);
    $open ? $order->update_meta_data('_tvn_request_open', 1) : $order->delete_meta_data('_tvn_request_open');
    $order->save();
    $order->add_order_note('Yêu cầu: ' . TVN_REQ_STATUS[$status] . ($reply ? ' – ' . $reply : ''), !empty($_POST['notify']));
    tvn_admin_back('Đã cập nhật yêu cầu' . (!empty($_POST['notify']) ? ' và gửi email cho khách.' : '.') . ($status === 'done' ? ' Hoàn tiền (nếu có) làm ở nút Refund của đơn WooCommerce.' : ''));
});

function tvn_page_requests() {
    $show_all = !empty($_GET['tatca']);
    $orders = $show_all ? tvn_tvn_orders(['date_created' => '>' . (time() - 90 * DAY_IN_SECONDS)]) : tvn_tvn_orders(['meta_key' => '_tvn_request_open', 'meta_value' => '1']);
    echo '<div class="wrap"><h1>Yêu cầu đổi/hoàn</h1><p>' . ($show_all ? '<a href="' . esc_url(admin_url('admin.php?page=tvn-requests')) . '">Chỉ yêu cầu đang chờ</a>' : '<a href="' . esc_url(admin_url('admin.php?page=tvn-requests&tatca=1')) . '">Xem cả yêu cầu đã xử lý (90 ngày)</a>') . '</p>';
    echo '<table class="widefat striped"><thead><tr><th>Đơn</th><th>Khách</th><th>Yêu cầu</th><th>Xử lý</th></tr></thead><tbody>';
    $n = 0;
    foreach ($orders as $o) foreach ((array) ($o->get_meta('_tvn_requests') ?: []) as $r) {
        if (!$show_all && !in_array($r['status'], ['open', 'quoted'], true)) continue;
        $n++;
        echo '<tr><td>' . tvn_order_link($o) . '<br>' . tvn_route_of($o) . '</td><td>' . esc_html($o->get_billing_first_name()) . '<br>' . esc_html($o->get_billing_phone()) . '</td>';
        echo '<td><strong>' . esc_html(TVN_REQ_TYPES[$r['type']]) . '</strong> · ' . esc_html(wp_date('H:i d/m/Y', $r['at'])) . '<br>' . esc_html($r['note']) . '</td><td>';
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '"><input type="hidden" name="action" value="tvn_req_update"><input type="hidden" name="order_id" value="' . $o->get_id() . '"><input type="hidden" name="rid" value="' . esc_attr($r['id']) . '">' . wp_nonce_field('tvn_req_update_' . $o->get_id(), '_wpnonce', true, false);
        echo '<select name="status">'; foreach (TVN_REQ_STATUS as $k => $l) echo '<option value="' . $k . '"' . selected($r['status'], $k, false) . '>' . esc_html($l) . '</option>'; echo '</select> ';
        echo '<textarea name="reply" rows="2" cols="40" placeholder="Phản hồi cho khách (phí đổi/hoàn, hướng dẫn)">' . esc_textarea($r['reply']) . '</textarea><br><label><input type="checkbox" name="notify" value="1" checked> Gửi email cho khách</label> <button class="button button-primary">Lưu</button></form></td></tr>';
    }
    if (!$n) echo '<tr><td colspan="4">Không có yêu cầu.</td></tr>';
    echo '</tbody></table><p class="description">Đổi/hoàn trên hãng làm theo điều kiện vé (Tripota chưa có API đổi/hoàn tự động). Hoàn tiền cho khách: nút Refund trong đơn WooCommerce.</p></div>';
}

/** Dòng đối soát của một đơn. */
function tvn_reconcile_row($o) {
    $paid = $o->get_date_paid();
    return [
        'don' => $o->get_id(), 'pnr' => $o->get_meta('_tvn_pnr'), 'nguon' => $o->get_meta('_tvn_mode') === 'live' ? 'Tripota' : 'Mẫu',
        'tao' => $o->get_date_created() ? wp_date('Y-m-d H:i', $o->get_date_created()->getTimestamp()) : '',
        'tra_tien' => $paid ? wp_date('Y-m-d H:i', $paid->getTimestamp()) : '', 'cong' => $o->get_payment_method_title(), 'ma_gd' => $o->get_transaction_id(),
        'trang_thai' => wc_get_order_status_name($o->get_status()), 'gia_nhap' => (int) $o->get_meta('_tvn_net'), 'phi' => (int) $o->get_meta('_tvn_service_fee'),
        'tong' => (int) round($o->get_total()), 'hoan' => (int) round($o->get_total_refunded()),
        'so_ve' => implode(' ', wp_list_pluck((array) ($o->get_meta('_tvn_tickets') ?: []), 'number')), 'chang' => wp_strip_all_tags(tvn_route_of($o)),
        'khach' => $o->get_billing_first_name(), 'email' => $o->get_billing_email(),
    ];
}

function tvn_reconcile_range() {
    $tu = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['tu'] ?? '') ? $_GET['tu'] : wp_date('Y-m-01');
    $den = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['den'] ?? '') ? $_GET['den'] : wp_date('Y-m-d');
    return [$tu, $den];
}

function tvn_reconcile_orders($tu, $den) {
    return tvn_tvn_orders(['date_created' => strtotime($tu . ' 00:00:00 Asia/Ho_Chi_Minh') . '...' . strtotime($den . ' 23:59:59 Asia/Ho_Chi_Minh'), 'status' => ['processing', 'completed', 'on-hold', 'refunded'], 'limit' => 5000]);
}

add_action('admin_post_tvn_reconcile_csv', function () {
    if (!current_user_can('tvn_finance') || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'tvn_csv')) wp_die('Không có quyền.');
    [$tu, $den] = tvn_reconcile_range();
    tvn_audit('Xuất CSV đối soát', "$tu → $den");
    nocache_headers();
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="doi-soat-' . $tu . '-' . $den . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // BOM cho Excel
    $first = true;
    foreach (tvn_reconcile_orders($tu, $den) as $o) {
        $row = tvn_reconcile_row($o);
        if ($first) { fputcsv($out, array_keys($row), ',', '"', '\\', "\r\n"); $first = false; }
        fputcsv($out, array_map(fn($v) => is_string($v) && preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v, $row), ',', '"', '\\', "\r\n");
    }
    exit;
});

function tvn_page_reconcile() {
    [$tu, $den] = tvn_reconcile_range();
    $rows = array_map('tvn_reconcile_row', tvn_reconcile_orders($tu, $den));
    $sum = fn($k) => array_sum(array_column($rows, $k));
    echo '<div class="wrap"><h1>Đối soát</h1><form method="get"><input type="hidden" name="page" value="tvn-reconcile">Từ <input type="date" name="tu" value="' . esc_attr($tu) . '"> đến <input type="date" name="den" value="' . esc_attr($den) . '"> <button class="button">Xem</button> ';
    echo '<a class="button" href="' . esc_url(wp_nonce_url(admin_url("admin-post.php?action=tvn_reconcile_csv&tu=$tu&den=$den"), 'tvn_csv')) . '">Xuất CSV</a></form>';
    printf('<p>%d đơn đã thanh toán · Tổng thu %s · Giá nhập %s · Phí dịch vụ %s · Đã hoàn %s</p>', count($rows), tvn_money($sum('tong')), tvn_money($sum('gia_nhap')), tvn_money($sum('phi')), tvn_money($sum('hoan')));
    $an = tvn_anomalies();
    if ($an) { echo '<h2>Bất thường</h2><ul>'; foreach ($an as [$o, $why]) echo '<li>' . tvn_order_link($o) . ' · ' . esc_html($why) . '</li>'; echo '</ul>'; }
    echo '<table class="widefat striped"><thead><tr><th>Đơn</th><th>Nguồn</th><th>Trả tiền</th><th>Cổng / mã GD</th><th>Trạng thái</th><th>Giá nhập</th><th>Phí</th><th>Tổng</th><th>Hoàn</th><th>Số vé</th></tr></thead><tbody>';
    foreach ($rows as $r) printf('<tr><td>#%d %s</td><td>%s</td><td>%s</td><td>%s<br><code>%s</code></td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>',
        $r['don'], esc_html($r['pnr']), esc_html($r['nguon']), esc_html($r['tra_tien']), esc_html($r['cong']), esc_html($r['ma_gd']), esc_html($r['trang_thai']),
        esc_html(tvn_money($r['gia_nhap'])), esc_html(tvn_money($r['phi'])), esc_html(tvn_money($r['tong'])), esc_html($r['hoan'] ? tvn_money($r['hoan']) : ''), esc_html($r['so_ve']));
    if (!$rows) echo '<tr><td colspan="10">Không có đơn.</td></tr>';
    echo '</tbody></table></div>';
}

function tvn_page_stats() {
    [$tu, $den] = isset($_GET['tu']) ? tvn_reconcile_range() : [wp_date('Y-m-d', time() - 29 * DAY_IN_SECONDS), wp_date('Y-m-d')];
    $s = get_option('tvn_stats', []);
    echo '<div class="wrap"><h1>Số liệu</h1><form method="get"><input type="hidden" name="page" value="tvn-stats">Từ <input type="date" name="tu" value="' . esc_attr($tu) . '"> đến <input type="date" name="den" value="' . esc_attr($den) . '"> <button class="button">Xem</button></form>';
    $tot = ['search' => 0, 'hold' => 0, 'paid' => 0, 'issued' => 0];
    $rows = '';
    for ($d = $den; $d >= $tu; $d = gmdate('Y-m-d', strtotime($d . ' -1 day'))) {
        $r = $s[$d] ?? [];
        foreach ($tot as $k => $v) $tot[$k] += $r[$k] ?? 0;
        $rows .= sprintf('<tr><td>%s</td><td>%d</td><td>%d</td><td>%d</td><td>%d</td></tr>', esc_html($d), $r['search'] ?? 0, $r['hold'] ?? 0, $r['paid'] ?? 0, $r['issued'] ?? 0);
        if (strlen($rows) > 60000) break;
    }
    $rate = fn($a, $b) => $b ? round($a * 100 / $b, 1) . '%' : '–';
    printf('<p>Lượt tìm %d · Giữ chỗ %d (%s lượt tìm) · Thanh toán %d (%s giữ chỗ) · Xuất vé %d (%s thanh toán)</p>',
        $tot['search'], $tot['hold'], $rate($tot['hold'], $tot['search']), $tot['paid'], $rate($tot['paid'], $tot['hold']), $tot['issued'], $rate($tot['issued'], $tot['paid']));
    $rows_orders = array_map('tvn_reconcile_row', tvn_reconcile_orders($tu, $den));
    printf('<p>Doanh thu đơn đã thanh toán: %s · Phí dịch vụ: %s</p>', tvn_money(array_sum(array_column($rows_orders, 'tong'))), tvn_money(array_sum(array_column($rows_orders, 'phi'))));
    echo '<table class="widefat striped" style="max-width:700px"><thead><tr><th>Ngày</th><th>Lượt tìm</th><th>Giữ chỗ</th><th>Thanh toán</th><th>Xuất vé</th></tr></thead><tbody>' . $rows . '</tbody></table>';
    echo '<p class="description">Bộ đếm bắt đầu từ khi cài bản 0.4.0. Báo cáo bán hàng chi tiết: WooCommerce → Analytics.</p></div>';
}

add_action('admin_post_tvn_invoice_save', function () {
    $id = absint($_POST['order_id'] ?? 0);
    if (!current_user_can('tvn_finance') || !wp_verify_nonce($_POST['_wpnonce'] ?? '', 'tvn_inv_' . $id)) wp_die('Không có quyền.');
    $order = wc_get_order($id);
    $no = sanitize_text_field(wp_unslash($_POST['so'] ?? ''));
    if ($order) {
        $inv = (array) ($order->get_meta('_tvn_invoice') ?: []);
        $inv['so'] = $no; $inv['ngay'] = $no ? time() : null; $inv['by'] = wp_get_current_user()->user_login;
        $order->update_meta_data('_tvn_invoice', $inv); $order->save();
        $order->add_order_note($no ? "Đã xuất hóa đơn điện tử số $no." : 'Xóa số hóa đơn.');
    }
    tvn_admin_back('Đã lưu số hóa đơn.');
});

function tvn_page_invoices() {
    $orders = array_filter(tvn_tvn_orders(['status' => ['completed', 'processing'], 'date_created' => '>' . (time() - 120 * DAY_IN_SECONDS)]), fn($o) => $o->get_meta('_tvn_invoice'));
    $pending = !empty($_GET['tatca']) ? $orders : array_filter($orders, fn($o) => empty($o->get_meta('_tvn_invoice')['so']));
    echo '<div class="wrap"><h1>Hóa đơn điện tử</h1><p>Đơn khách yêu cầu hóa đơn công ty. Chưa kết nối nhà cung cấp HĐĐT (theo NĐ 254/2026): xuất trên phần mềm hóa đơn rồi ghi số vào đây. <a href="' . esc_url(admin_url('admin.php?page=tvn-invoices&tatca=1')) . '">Xem cả đơn đã xuất (120 ngày)</a></p>';
    echo '<table class="widefat striped"><thead><tr><th>Đơn</th><th>Đơn vị</th><th>Giá trị</th><th>Số hóa đơn</th></tr></thead><tbody>';
    foreach ($pending as $o) {
        $i = $o->get_meta('_tvn_invoice');
        printf('<tr><td>%s<br>%s</td><td><strong>%s</strong><br>MST %s<br>%s<br>%s</td><td>Tổng %s<br>trong đó phí dịch vụ %s</td><td><form method="post" action="%s"><input type="hidden" name="action" value="tvn_invoice_save"><input type="hidden" name="order_id" value="%d">%s<input name="so" value="%s" placeholder="Số hóa đơn"> <button class="button">Lưu</button></form></td></tr>',
            tvn_order_link($o), esc_html($o->get_status() === 'completed' ? 'Đã xuất vé' : 'Chờ xuất vé'), esc_html($i['ten']), esc_html($i['mst']), esc_html($i['dc']), esc_html($i['em'] ?: $o->get_billing_email()),
            esc_html(tvn_money($o->get_total())), esc_html(tvn_money($o->get_meta('_tvn_service_fee'))), esc_url(admin_url('admin-post.php')), $o->get_id(), wp_nonce_field('tvn_inv_' . $o->get_id(), '_wpnonce', true, false), esc_attr($i['so'] ?? ''));
    }
    if (!$pending) echo '<tr><td colspan="4">Không có đơn chờ hóa đơn.</td></tr>';
    echo '</tbody></table></div>';
}

function tvn_page_audit() {
    echo '<div class="wrap"><h1>Nhật ký thao tác</h1><p class="description">Đổi cài đặt và thao tác trên đơn của nhân viên (500 dòng gần nhất). Lịch sử từng đơn xem ở ghi chú đơn.</p><table class="widefat striped"><thead><tr><th>Lúc</th><th>Người</th><th>Thao tác</th><th>Chi tiết</th></tr></thead><tbody>';
    foreach ((array) get_option('tvn_audit', []) as $r) printf('<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', esc_html(wp_date('H:i:s d/m/Y', $r['t'])), esc_html($r['u']), esc_html($r['a']), esc_html($r['d']));
    echo '</tbody></table></div>';
}
