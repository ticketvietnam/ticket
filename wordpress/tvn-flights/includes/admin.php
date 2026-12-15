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
    echo tvn_booking_html($order);
    printf('<p>Giá nhập: %s · Phí dịch vụ: %s</p>', esc_html(tvn_money($order->get_meta('_tvn_net'))), esc_html(tvn_money($order->get_meta('_tvn_service_fee'))));
    if ($order->has_status(['processing', 'on-hold']) && !$order->get_meta('_tvn_tickets')) {
        $url = wp_nonce_url(admin_url('admin-post.php?action=tvn_issue&order_id=' . $order->get_id()), 'tvn_issue_' . $order->get_id());
        printf('<p><a class="button button-primary" href="%s" onclick="return confirm(\'Xuất vé sẽ trừ tiền đại lý. Tiếp tục?\')">Xuất vé ngay</a></p>', esc_url($url));
    }
}

add_action('admin_post_tvn_issue', function () {
    $id = (int) ($_GET['order_id'] ?? 0);
    if (!current_user_can('edit_shop_orders') || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'tvn_issue_' . $id)) wp_die('Không có quyền.');
    $order = wc_get_order($id);
    if ($order && $order->has_status('on-hold')) $order->update_status('processing', 'Nhân viên cho xuất lại.');
    $order && $order->add_order_note('Xuất vé tay bởi ' . wp_get_current_user()->user_login);
    tvn_issue_ticket($id);
    wp_safe_redirect(wp_get_referer() ?: admin_url());
    exit;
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
    add_submenu_page('woocommerce', 'Vé máy bay', 'Vé máy bay', 'manage_woocommerce', 'tvn-flights', 'tvn_settings_page');
});
add_action('admin_init', function () {
    register_setting('tvn_flights', 'tvn_service_fee', ['type' => 'integer', 'sanitize_callback' => 'absint']);
    register_setting('tvn_flights', 'tvn_issue_enabled', ['type' => 'string', 'sanitize_callback' => fn($v) => $v === 'yes' ? 'yes' : 'no']);
});
function tvn_settings_page() { ?>
    <div class="wrap"><h1>Vé máy bay</h1>
        <form method="post" action="options.php">
            <?php settings_fields('tvn_flights'); ?>
            <table class="form-table">
                <tr><th>Phí dịch vụ (đồng / khách / chiều)</th><td><input type="number" name="tvn_service_fee" value="<?php echo (int) get_option('tvn_service_fee'); ?>" step="1000" min="0"></td></tr>
                <tr><th>Tự xuất vé sau khi thanh toán</th><td><label><input type="checkbox" name="tvn_issue_enabled" value="yes" <?php checked(get_option('tvn_issue_enabled'), 'yes'); ?>> Bật</label></td></tr>
            </table>
            <?php submit_button(); ?>
        </form>
        <p>Dữ liệu mẫu. Kịch bản lỗi theo email liên hệ: <code>giucho-loi</code>, <code>hethan-som</code> (giữ 2 phút), <code>xuatve-loi</code>.</p>
    </div>
<?php }
