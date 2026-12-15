<?php
/**
 * Plugin Name: TicketVietnam – Vé máy bay
 * Description: Bán vé máy bay trên WooCommerce qua Tripota Flight Hub: tìm chuyến, đặt vé 5 bước, kiểm giá, giữ chỗ, thanh toán VNPay/payOS, xuất vé có hạn mức, mặt vé, email nhắc bay, yêu cầu đổi/hoàn, đối soát, số liệu, hóa đơn, vai trò Kế toán/CSKH, phí dịch vụ theo chính sách, bản đồ chặng bay. Chưa cấu hình Tripota thì dùng dữ liệu mẫu.
 * Version: 0.6.0
 * Author: TicketVietnam
 * Requires at least: 6.5
 * Requires PHP: 8.1
 * Requires Plugins: woocommerce
 * Text Domain: tvn-flights
 */

if (!defined('ABSPATH')) exit;

define('TVN_FLIGHTS_FILE', __FILE__);
define('TVN_UI_VERSION', '0.6.0');

require_once __DIR__ . '/includes/mock.php';
require_once __DIR__ . '/includes/tripota.php';
require_once __DIR__ . '/includes/security.php';
require_once __DIR__ . '/includes/payments.php';
require_once __DIR__ . '/includes/notify.php';
require_once __DIR__ . '/includes/ops.php';
require_once __DIR__ . '/includes/orders.php';
require_once __DIR__ . '/includes/shortcodes.php';
require_once __DIR__ . '/includes/booking.php';
require_once __DIR__ . '/includes/admin.php';
require_once __DIR__ . '/includes/map.php';
require_once __DIR__ . '/includes/legal.php';
require_once __DIR__ . '/includes/ui.php';
require_once __DIR__ . '/includes/search-ui.php';
require_once __DIR__ . '/includes/routes.php';
require_once __DIR__ . '/includes/home.php';
require_once __DIR__ . '/includes/results.php';
require_once __DIR__ . '/includes/route-pages.php';
require_once __DIR__ . '/includes/ui2.php';

// HPOS (bảng đơn hàng mới của WooCommerce).
add_action('before_woocommerce_init', function () {
    if (class_exists(\Automattic\WooCommerce\Utilities\FeaturesUtil::class)) {
        \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
    }
});

// Cổng thanh toán thử.
add_action('plugins_loaded', function () {
    if (!class_exists('WC_Payment_Gateway')) return;
    require_once __DIR__ . '/includes/gateway.php';
    add_filter('woocommerce_payment_gateways', function ($g) { $g[] = 'TVN_Test_Gateway'; return $g; });
});

register_activation_hook(__FILE__, 'tvn_activate');
function tvn_activate() {
    tvn_install_roles();
    // Sản phẩm ẩn làm "khung" cho dòng vé trong đơn WooCommerce.
    if (!get_option('tvn_ticket_product_id') && class_exists('WC_Product_Simple')) {
        $p = new WC_Product_Simple();
        $p->set_name('Vé máy bay');
        $p->set_status('private');
        $p->set_catalog_visibility('hidden');
        $p->set_virtual(true);
        $p->set_sold_individually(true);
        $p->set_regular_price('0');
        update_option('tvn_ticket_product_id', $p->save());
    }
    $pages = [
        'tvn_page_search' => ['Vé máy bay', 've-may-bay', '[tvn_search]'],
        'tvn_page_book'   => ['Đặt vé', 'dat-ve', '[tvn_book]'],
        'tvn_page_lookup' => ['Tra cứu đặt chỗ', 'tra-cuu', '[tvn_lookup]'],
    ];
    foreach ($pages as $opt => [$title, $slug, $content]) {
        if (get_option($opt) && get_post(get_option($opt))) continue;
        $id = wp_insert_post(['post_title' => $title, 'post_name' => $slug, 'post_content' => $content, 'post_status' => 'publish', 'post_type' => 'page']);
        update_option($opt, $id);
    }
    add_option('tvn_issue_enabled', 'no');  // xuất vé thật (trừ tiền) tắt cho tới khi chủ bật
    add_option('tvn_issue_daily_limit', 5);
    add_option('tvn_issue_max_amount', 10000000);
    add_option('tvn_hold_active_limit', 2);
    add_option('tvn_hold_daily_limit', 6);
    add_option('tvn_payment_live', 'no');   // cổng thanh toán thật cho khách
}

add_action('wp_enqueue_scripts', function () {
    wp_enqueue_style('tvn-flights', plugins_url('assets/tvn.css', __FILE__), [], (string) filemtime(__DIR__ . '/assets/tvn.css'));
});

// Tải trước phông Be Vietnam Pro (tự lưu trong assets/fonts, giấy phép OFL) để chữ không nhảy.
add_action('wp_head', function () {
    foreach (['latin-400', 'vietnamese-400', 'latin-700'] as $f) {
        $file = __DIR__ . "/assets/fonts/be-vietnam-pro-$f-normal.woff2";
        if (is_file($file)) printf('<link rel="preload" href="%s" as="font" type="font/woff2" crossorigin>' . "\n", esc_url(plugins_url("assets/fonts/be-vietnam-pro-$f-normal.woff2", __FILE__)));
    }
}, 2);

function tvn_money($v) {
    return number_format((float) $v, 0, ',', '.') . ' ₫';
}

function tvn_page_url($opt, $args = []) {
    $url = get_permalink((int) get_option($opt));
    return $args ? add_query_arg($args, $url) : $url;
}
