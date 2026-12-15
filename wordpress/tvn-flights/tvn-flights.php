<?php
/**
 * Plugin Name: TicketVietnam – Vé máy bay
 * Description: Bán vé máy bay trên WooCommerce: tìm chuyến, đặt vé 5 bước, giữ chỗ, thanh toán, xuất vé, email, tra cứu đặt chỗ, bản đồ chặng bay và quản trị đơn. Đang dùng dữ liệu mẫu cho tới khi kết nối Tripota.
 * Version: 0.2.0
 * Author: TicketVietnam
 * Requires at least: 6.5
 * Requires PHP: 8.1
 * Requires Plugins: woocommerce
 * Text Domain: tvn-flights
 */

if (!defined('ABSPATH')) exit;

define('TVN_FLIGHTS_FILE', __FILE__);

require_once __DIR__ . '/includes/mock.php';
require_once __DIR__ . '/includes/orders.php';
require_once __DIR__ . '/includes/shortcodes.php';
require_once __DIR__ . '/includes/booking.php';
require_once __DIR__ . '/includes/admin.php';
require_once __DIR__ . '/includes/map.php';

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
    add_option('tvn_service_fee', 0);       // đồng / khách / chiều
    add_option('tvn_issue_enabled', 'yes'); // công tắc xuất vé
}

add_action('wp_enqueue_scripts', function () {
    wp_enqueue_style('tvn-flights', plugins_url('assets/tvn.css', __FILE__), [], (string) filemtime(__DIR__ . '/assets/tvn.css'));
});

function tvn_money($v) {
    return number_format((float) $v, 0, ',', '.') . ' ₫';
}

function tvn_page_url($opt, $args = []) {
    $url = get_permalink((int) get_option($opt));
    return $args ? add_query_arg($args, $url) : $url;
}
