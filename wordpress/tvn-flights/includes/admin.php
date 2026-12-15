<?php
/**
 * Quản trị: dùng màn hình đơn hàng WooCommerce sẵn có (lọc, tìm, trạng thái, ghi chú, hoàn tiền),
 * thêm hộp "Đặt chỗ" + nút xuất vé tay, cột mã đặt chỗ, trang cài đặt phí dịch vụ/công tắc xuất vé.
 */
if (!defined('ABSPATH')) exit;

add_action('add_meta_boxes', function () {
    $screen = function_exists('wc_get_page_screen_id') ? wc_get_page_screen_id('shop-order') : 'shop_order';
    add_meta_box('tvn-booking', 'Đặt chỗ vé máy bay', 'tvn_order_meta_box', $screen, 'normal', 'high');
});

function tvn_order_meta_box($post_or_order) {
    $order = $post_or_order instanceof WC_Order ? $post_or_order : wc_get_order($post_or_order->ID);
    if (!$order || !$order->get_meta('_tvn_pnr')) { echo '<p>Đơn này không phải vé máy bay.</p>'; return; }
    $id = $order->get_id();
    $live = $order->get_meta('_tvn_mode') === 'live';
    echo tvn_booking_html($order);
    if (current_user_can('tvn_finance')) printf('<p>Nguồn: <strong>%s</strong> (hệ %s) · Giá nhập: %s · Phí dịch vụ: %s%s</p>',
        $live ? 'Tripota thật' : 'Dữ liệu mẫu', esc_html($order->get_meta('_tvn_system') ?: 'MOCK'),
        esc_html(tvn_money($order->get_meta('_tvn_net'))), esc_html(tvn_money($order->get_meta('_tvn_service_fee'))),
        $order->get_meta('_tvn_fee_rule') ? ' (' . esc_html($order->get_meta('_tvn_fee_rule')) . ')' : '');
    $state = $order->get_meta('_tvn_issue_state');
    $labels = ['issuing' => 'đang xuất', 'unknown' => 'CHƯA RÕ KẾT QUẢ, không xuất lại trước khi kiểm tra trên hãng', 'failed' => 'lỗi', 'done' => 'đã xuất'];
    if ($state) printf('<p>Xuất vé: <strong>%s</strong></p>', esc_html($labels[$state] ?? $state));
    if ($why = $order->get_meta('_tvn_issue_blocked')) printf('<p>Chờ duyệt: %s</p>', esc_html($why));
    if ($last = $order->get_meta('_tvn_recheck_last')) printf('<p>Lần kiểm tra gần nhất: %s</p>', esc_html($last));
    $btn = function ($action, $label, $confirm = '', $primary = false) use ($id) {
        $url = wp_nonce_url(admin_url("admin-post.php?action=$action&order_id=$id"), $action . '_' . $id);
        printf('<a class="button%s" href="%s"%s>%s</a> ', $primary ? ' button-primary' : '', esc_url($url),
            $confirm ? ' onclick="return confirm(' . esc_attr(wp_json_encode($confirm)) . ')"' : '', esc_html($label));
    };
    echo '<p>';
    if ($live && current_user_can('tvn_ops')) $btn('tvn_recheck', 'Kiểm tra trên hãng');
    if ($order->has_status(['processing', 'on-hold']) && !$order->get_meta('_tvn_tickets') && $state !== 'unknown' && $state !== 'issuing' && current_user_can('tvn_system')) {
        $btn('tvn_issue', 'Duyệt và xuất vé', $live ? 'Xuất vé sẽ TRỪ TIỀN đại lý trên Tripota. Tiếp tục?' : 'Xuất vé (dữ liệu mẫu)?', true);
    }
    printf('<a class="button" href="%s" target="_blank">Mặt vé</a> ', esc_url(add_query_arg('gia', 1, tvn_eticket_url($order))));
    if ($order->get_meta('_tvn_refund_due')) echo '<strong style="color:#b32d2e">Tiền về sau khi hủy giữ chỗ: cần hoàn tiền cho khách.</strong> ';
    if ($order->has_status('pending') && current_user_can('tvn_ops')) $btn('tvn_cancel', 'Hủy giữ chỗ', 'Hủy giữ chỗ trên hãng và hủy đơn?');
    echo '</p>';
}

function tvn_admin_order_action($action) {
    $id = (int) ($_GET['order_id'] ?? 0);
    $cap = ['tvn_issue' => 'tvn_system', 'tvn_recheck' => 'tvn_ops', 'tvn_cancel' => 'tvn_ops'][$action] ?? 'tvn_system';
    if (!current_user_can($cap) || !wp_verify_nonce($_GET['_wpnonce'] ?? '', $action . '_' . $id)) wp_die('Không có quyền.');
    $order = wc_get_order($id);
    if (!$order) wp_die('Không tìm thấy đơn.');
    return $order;
}

function tvn_admin_back($msg) {
    set_transient('tvn_admin_notice_' . get_current_user_id(), $msg, 60);
    wp_safe_redirect(wp_get_referer() ?: admin_url());
    exit;
}

add_action('admin_post_tvn_issue', function () {
    $order = tvn_admin_order_action('tvn_issue');
    $state = $order->get_meta('_tvn_issue_state');
    if ($state === 'unknown' || $state === 'issuing') tvn_admin_back('Đơn đang có lần xuất chưa rõ kết quả. Bấm "Kiểm tra trên hãng" trước.');
    $user = wp_get_current_user()->user_login;
    $order->update_meta_data('_tvn_issue_approved', $user);
    $order->delete_meta_data('_tvn_issue_state');
    $order->save();
    if ($order->has_status('on-hold')) $order->update_status('processing', "Nhân viên $user duyệt xuất lại.");
    else $order->add_order_note("Nhân viên $user duyệt xuất vé.");
    tvn_issue_ticket($order->get_id());
    $order = wc_get_order($order->get_id());
    tvn_admin_back($order->has_status('completed') ? 'Đã xuất vé.' : 'Chưa xuất được vé, xem ghi chú đơn.');
});

add_action('admin_post_tvn_recheck', function () {
    $order = tvn_admin_order_action('tvn_recheck');
    tvn_admin_back(tvn_recheck_order($order));
});

add_action('admin_post_tvn_cancel', function () {
    $order = tvn_admin_order_action('tvn_cancel');
    $ok = tvn_cancel_hold($order, 'Nhân viên ' . wp_get_current_user()->user_login . ' hủy giữ chỗ.');
    tvn_admin_back($ok ? 'Đã hủy giữ chỗ.' : 'Hủy trên hãng lỗi, hệ thống sẽ thử lại sau 10 phút.');
});

add_action('admin_notices', function () {
    $k = 'tvn_admin_notice_' . get_current_user_id();
    if ($m = get_transient($k)) { delete_transient($k); printf('<div class="notice notice-info is-dismissible"><p>%s</p></div>', esc_html($m)); }
});

// Cột "Mã đặt chỗ" trong danh sách đơn (cả HPOS và kiểu cũ).
foreach (['manage_woocommerce_page_wc-orders_columns', 'manage_edit-shop_order_columns'] as $f) {
    add_filter($f, function ($cols) {
        $new = [];
        foreach ($cols as $k => $v) { $new[$k] = $v; if ($k === 'order_number') $new['tvn_pnr'] = 'Mã đặt chỗ'; }
        return $new;
    });
}
add_action('manage_woocommerce_page_wc-orders_custom_column', function ($col, $order) {
    if ($col === 'tvn_pnr') echo esc_html($order->get_meta('_tvn_pnr'));
}, 10, 2);
add_action('manage_shop_order_posts_custom_column', function ($col, $id) {
    if ($col === 'tvn_pnr') echo esc_html(wc_get_order($id)->get_meta('_tvn_pnr'));
}, 10, 2);

// Trang cài đặt: WooCommerce → Vé máy bay.
add_action('admin_menu', function () {
    add_submenu_page('woocommerce', 'Vé máy bay', 'Vé máy bay', 'tvn_system', 'tvn-flights', 'tvn_settings_page');
});
add_action('admin_init', function () {
    register_setting('tvn_flights', 'tvn_payment_live', ['type' => 'string', 'sanitize_callback' => fn($v) => $v === 'yes' ? 'yes' : 'no']);
    register_setting('tvn_flights', 'tvn_issue_enabled', ['type' => 'string', 'sanitize_callback' => fn($v) => $v === 'yes' ? 'yes' : 'no']);
    foreach (['tvn_issue_daily_limit', 'tvn_issue_max_amount', 'tvn_hold_active_limit', 'tvn_hold_daily_limit'] as $o) {
        register_setting('tvn_flights', $o, ['type' => 'integer', 'sanitize_callback' => 'absint']);
    }
});

add_action('admin_post_tvn_tp_test', function () {
    if (!current_user_can('tvn_system') || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'tvn_tp_test')) wp_die('Không có quyền.');
    if (tvn_tp_mode() !== 'live') tvn_admin_back('Đang ở chế độ dữ liệu mẫu (thiếu cấu hình hoặc TVN_TRIPOTA_MODE=mock): chỉ thử đăng nhập khi đã đủ cấu hình.');
    try {
        tvn_tp_token(true);
        tvn_admin_back('Kết nối Tripota thành công: đăng nhập được, đã nhận token.');
    } catch (TVN_Tripota_Error $e) {
        tvn_admin_back('Kết nối Tripota lỗi: ' . $e->getMessage());
    }
});

add_action('admin_post_tvn_fee_rules', function () {
    if (!current_user_can('tvn_system') || !wp_verify_nonce($_POST['_wpnonce'] ?? '', 'tvn_fee_rules')) wp_die('Không có quyền.');
    $rules = [];
    foreach ((array) ($_POST['r'] ?? []) as $r) {
        $name = sanitize_text_field(wp_unslash($r['name'] ?? ''));
        if ($name === '' || !empty($r['delete'])) continue;
        $date = fn($v) => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $v) ? $v : '';
        $rules[] = [
            'id' => preg_replace('/[^a-z0-9]/', '', (string) ($r['id'] ?? '')) ?: 'r' . bin2hex(random_bytes(4)),
            'name' => $name, 'active' => !empty($r['active']),
            'airline' => strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($r['airline'] ?? ''))),
            'scope' => in_array($r['scope'] ?? '', ['ALL', 'DOMESTIC', 'INTERNATIONAL'], true) ? $r['scope'] : 'ALL',
            'adt' => absint($r['adt'] ?? 0), 'chd' => absint($r['chd'] ?? 0), 'inf' => absint($r['inf'] ?? 0),
            'from' => $date($r['from'] ?? ''), 'to' => $date($r['to'] ?? ''), 'priority' => (int) ($r['priority'] ?? 0),
        ];
    }
    update_option('tvn_fee_rules', $rules, false);
    tvn_admin_back('Đã lưu ' . count($rules) . ' chính sách phí. Giá mới áp dụng cho các lượt tìm từ bây giờ.');
});

function tvn_settings_page() {
    $mode = tvn_tp_mode();
    $rules = tvn_fee_rules();
    $rules[] = ['id' => '', 'name' => '', 'active' => true, 'airline' => '', 'scope' => 'ALL', 'adt' => 0, 'chd' => 0, 'inf' => 0, 'from' => '', 'to' => '', 'priority' => 0];
    $issued = (int) get_option('tvn_issued_' . wp_date('Y-m-d'), 0); ?>
    <div class="wrap"><h1>Vé máy bay</h1>
        <h2>Kết nối Tripota</h2>
        <p>Chế độ: <strong><?php echo $mode === 'live' ? 'Tripota thật' : 'Dữ liệu mẫu'; ?></strong>
            <?php if ($mode === 'live'): ?> · Hệ tìm: <?php echo esc_html(implode(', ', tvn_tp_systems())); ?><?php endif; ?>
            · Cấu hình trong <code>wp-config.php</code> (hằng <code>TVN_TRIPOTA_*</code>), không lưu trong CSDL.</p>
        <p><a class="button" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=tvn_tp_test'), 'tvn_tp_test')); ?>">Kiểm tra kết nối</a>
            <span class="description">Chỉ đăng nhập lấy token, không tìm hay đặt chỗ. Nhật ký mỗi lệnh gọi: WooCommerce → Trạng thái → Nhật ký, nguồn <code>tvn-tripota</code>.</span></p>

        <h2 id="tvn-preflight">Kiểm tra sẵn sàng chạy thật</h2>
        <?php $pf = get_transient('tvn_preflight_' . get_current_user_id()); tvn_preflight_table($pf ?: tvn_preflight(false)); ?>
        <p><a class="button" href="<?php echo esc_url(wp_nonce_url(admin_url('admin-post.php?action=tvn_preflight'), 'tvn_preflight')); ?>">Kiểm tra lại, gồm thử kết nối Tripota</a>
            <span class="description"><?php echo $pf ? 'Kết quả có thử kết nối (lưu 10 phút).' : 'Chưa thử kết nối mạng.'; ?> Chỉ đăng nhập lấy token, không tìm hay đặt chỗ. Trên máy chủ: <code>wp tvn preflight --network</code>.</span></p>

        <h2>Xuất vé và hạn mức</h2>
        <form method="post" action="options.php">
            <?php settings_fields('tvn_flights'); ?>
            <table class="form-table">
                <tr><th>Thanh toán thật cho khách</th><td><label><input type="checkbox" name="tvn_payment_live" value="yes" <?php checked(get_option('tvn_payment_live'), 'yes'); ?>> Bật (khách thấy VNPay/payOS cho đơn Tripota thật)</label><p class="description">Tắt thì chỉ quản trị viên thấy cổng thật (để thử sandbox). Khóa cổng: <?php echo tvn_vnpay_cfg() ? 'VNPay có' : 'VNPay chưa có'; ?>, <?php echo tvn_payos_cfg() ? 'payOS có' : 'payOS chưa có'; ?> (hằng TVN_VNPAY_*, TVN_PAYOS_* trong wp-config.php). Cảnh báo Telegram: <?php echo tvn_const('TVN_TELEGRAM_BOT_TOKEN') && tvn_const('TVN_TELEGRAM_CHAT_ID') ? 'có' : 'chưa cấu hình (TVN_TELEGRAM_*)'; ?>.</p></td></tr>
                <tr><th>Tự xuất vé thật sau khi thanh toán</th><td><label><input type="checkbox" name="tvn_issue_enabled" value="yes" <?php checked(get_option('tvn_issue_enabled'), 'yes'); ?>> Bật (xuất vé trừ tiền đại lý trên Tripota)</label><p class="description">Tắt thì đơn đã thanh toán chờ nhân viên bấm "Duyệt và xuất vé". Đơn dữ liệu mẫu luôn tự xuất.</p></td></tr>
                <tr><th>Số đơn tự xuất mỗi ngày</th><td><input type="number" name="tvn_issue_daily_limit" value="<?php echo (int) get_option('tvn_issue_daily_limit', 5); ?>" min="0"> <span class="description">Hôm nay đã tự xuất <?php echo $issued; ?>. 0 = không giới hạn.</span></td></tr>
                <tr><th>Giá nhập tối đa một đơn tự xuất (đồng)</th><td><input type="number" name="tvn_issue_max_amount" value="<?php echo (int) get_option('tvn_issue_max_amount', 10000000); ?>" min="0" step="100000"> <span class="description">Vượt mức thì chờ nhân viên duyệt. 0 = không giới hạn.</span></td></tr>
                <tr><th>Đặt chỗ đang giữ tối đa (mỗi email/SĐT)</th><td><input type="number" name="tvn_hold_active_limit" value="<?php echo (int) get_option('tvn_hold_active_limit', 2); ?>" min="1"></td></tr>
                <tr><th>Lần giữ chỗ tối đa trong 24 giờ (mỗi email/SĐT)</th><td><input type="number" name="tvn_hold_daily_limit" value="<?php echo (int) get_option('tvn_hold_daily_limit', 6); ?>" min="1"></td></tr>
            </table>
            <?php submit_button('Lưu cài đặt'); ?>
        </form>

        <h2>Chính sách phí dịch vụ</h2>
        <p class="description">Mức phí mỗi khách mỗi chiều. Khi nhiều chính sách cùng khớp: chính sách có hãng cụ thể thắng, rồi phạm vi cụ thể, rồi ưu tiên cao hơn. Không chính sách nào khớp thì phí 0. Dòng trống cuối để thêm mới; xóa tên hoặc tích "Xóa" để bỏ.</p>
        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
            <input type="hidden" name="action" value="tvn_fee_rules"><?php wp_nonce_field('tvn_fee_rules'); ?>
            <table class="widefat striped"><thead><tr><th>Tên</th><th>Bật</th><th>Hãng</th><th>Phạm vi</th><th>Người lớn</th><th>Trẻ em</th><th>Em bé</th><th>Từ ngày</th><th>Đến ngày</th><th>Ưu tiên</th><th>Xóa</th></tr></thead><tbody>
            <?php foreach ($rules as $i => $r): $n = "r[$i]"; ?>
                <tr>
                    <td><input type="hidden" name="<?php echo $n; ?>[id]" value="<?php echo esc_attr($r['id']); ?>"><input name="<?php echo $n; ?>[name]" value="<?php echo esc_attr($r['name']); ?>" placeholder="<?php echo $r['id'] ? '' : 'Thêm chính sách mới'; ?>"></td>
                    <td><input type="checkbox" name="<?php echo $n; ?>[active]" value="1" <?php checked(!empty($r['active'])); ?>></td>
                    <td><input name="<?php echo $n; ?>[airline]" value="<?php echo esc_attr($r['airline']); ?>" size="3" placeholder="Mọi hãng"></td>
                    <td><select name="<?php echo $n; ?>[scope]"><?php foreach (['ALL' => 'Mọi chặng', 'DOMESTIC' => 'Nội địa', 'INTERNATIONAL' => 'Quốc tế'] as $k => $l): ?><option value="<?php echo $k; ?>"<?php selected($r['scope'], $k); ?>><?php echo esc_html($l); ?></option><?php endforeach; ?></select></td>
                    <?php foreach (['adt', 'chd', 'inf'] as $t): ?><td><input type="number" name="<?php echo $n . "[$t]"; ?>" value="<?php echo (int) $r[$t]; ?>" min="0" step="1000" style="width:100px"></td><?php endforeach; ?>
                    <td><input type="date" name="<?php echo $n; ?>[from]" value="<?php echo esc_attr($r['from']); ?>"></td>
                    <td><input type="date" name="<?php echo $n; ?>[to]" value="<?php echo esc_attr($r['to']); ?>"></td>
                    <td><input type="number" name="<?php echo $n; ?>[priority]" value="<?php echo (int) $r['priority']; ?>" style="width:70px"></td>
                    <td><?php if ($r['id']): ?><input type="checkbox" name="<?php echo $n; ?>[delete]" value="1"><?php endif; ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody></table>
            <?php submit_button('Lưu chính sách phí'); ?>
        </form>
        <?php if ($mode !== 'live'): ?><p>Dữ liệu mẫu. Kịch bản lỗi theo email liên hệ: <code>giucho-loi</code>, <code>hethan-som</code> (giữ 2 phút), <code>xuatve-loi</code>.</p><?php endif; ?>
        <?php do_action('tvn_settings_extra'); ?>
    </div>
<?php }
