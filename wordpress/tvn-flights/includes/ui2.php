<?php
/**
 * UI 2.0 (0.6.0): trạng thái giao dịch thống nhất, dải "dữ liệu mẫu", nội dung thương mại tạm,
 * SEO chung (Organization, WebSite, Open Graph, noindex trang giao dịch), liên kết bỏ qua điều hướng.
 * Không đổi nghiệp vụ: chỉ đọc trạng thái đơn mà backend đã ghi.
 */
if (!defined('ABSPATH')) exit;

// ---------------- Trạng thái giao dịch (ánh xạ từ trạng thái backend) ----------------

/**
 * Trả ['key', 'label', 'tone', 'pay', 'ticket'] cho một đơn vé.
 * tone: info | ok | warn | bad | muted (màu nhãn). Không suy diễn: chỉ dựa trạng thái WooCommerce + meta đã lưu.
 */
function tvn_status_view($order) {
    $s = $order->get_status();
    $paid = (bool) $order->get_meta('_tvn_paid_txn') || $order->has_status(['processing', 'completed']);
    $refund_open = false;
    foreach ((array) ($order->get_meta('_tvn_requests') ?: []) as $r) if (($r['type'] ?? '') === 'hoan' && in_array($r['status'] ?? '', ['open', 'quoted'], true)) $refund_open = true;
    if ($s === 'pending' && function_exists('tvn_hold_expired') && tvn_hold_expired($order)) $v = ['het-han', 'Hết hạn giữ chỗ', 'muted'];
    elseif ($s === 'pending') $v = ['cho-tt', 'Chờ thanh toán', 'warn'];
    elseif ($s === 'completed' && $refund_open) $v = ['hoan', 'Đang xử lý hoàn vé', 'info'];
    elseif ($s === 'completed') $v = ['da-xuat', 'Đã xuất vé', 'ok'];
    elseif ($s === 'processing') $v = ['da-tt', 'Đã thanh toán, đang xuất vé', 'info'];
    elseif ($s === 'on-hold') $v = ['xu-ly', 'Đã thanh toán, đang xử lý', 'info'];
    elseif ($s === 'refunded') $v = ['da-hoan', 'Đã hoàn tiền', 'muted'];
    elseif ($s === 'failed') $v = ['tt-loi', 'Thanh toán chưa thành công', 'bad'];
    else $v = ['da-huy', 'Đã hủy', 'muted'];
    return [
        'key' => $v[0], 'label' => $v[1], 'tone' => $v[2],
        'pay' => $s === 'refunded' ? 'Đã hoàn tiền' : ($paid ? 'Đã thanh toán' : ($v[0] === 'cho-tt' ? 'Chưa thanh toán' : 'Không thu tiền')),
        'ticket' => $s === 'completed' ? 'Đã xuất' : ($paid && !$order->has_status(['cancelled', 'refunded']) ? 'Đang xuất' : 'Chưa xuất'),
    ];
}

function tvn_status_badge($order) {
    $v = tvn_status_view($order);
    return '<span class="tvn-st tvn-st-' . esc_attr($v['tone']) . '">' . esc_html($v['label']) . '</span>';
}

// ---------------- Dải "dữ liệu mẫu" ----------------

/** Hiện khi chưa nối Tripota thật: khách biết giá/chuyến là mẫu, không có giao dịch tiền thật. */
function tvn_demo_mode() { return tvn_tp_mode() !== 'live'; }

add_action('wp_body_open', function () {
    if (!tvn_demo_mode() || is_admin()) return;
    echo '<div class="tvn-demo" role="note">' . tvn_icon('info', 16) . '<span><b>Bản chạy thử.</b> Giá và chuyến bay là dữ liệu mẫu, chưa nhận thanh toán thật.</span></div>';
}, 4);

// ---------------- Bỏ qua điều hướng (bàn phím, trình đọc màn hình) ----------------

add_action('wp_body_open', function () {
    if (!tvn_chrome_on()) return;
    echo '<a class="tvn-skip" href="#main">Bỏ qua, tới nội dung chính</a>';
}, 1);

// ---------------- Nội dung thương mại tạm (chủ site cập nhật sau) ----------------

add_action('tvn_ui_upgrade', function () {
    // Tên và hotline do chủ dự án cung cấp 15/12/2026; trường khác để "Đang cập nhật", không tự bịa.
    $b = get_option('tvn_business', []);
    if (!is_array($b)) $b = [];
    if (empty($b['brand'])) $b['brand'] = 'TicketVietnam';
    if (empty($b['phone'])) $b['phone'] = '0865577177';
    update_option('tvn_business', $b, false);

    // Trang mặc định không dùng: chuyển nháp. Trang WooCommerce: tên tiếng Việt.
    if (($p = get_page_by_path('sample-page')) && $p->post_status === 'publish') wp_update_post(['ID' => $p->ID, 'post_status' => 'draft']);
    // Bài mẫu "Hello world!" của WordPress: chuyển nháp để không lọt vào sơ đồ trang.
    if (($p = get_page_by_path('hello-world', OBJECT, 'post')) && $p->post_status === 'publish' && $p->post_title === 'Hello world!') wp_update_post(['ID' => $p->ID, 'post_status' => 'draft']);
    $names = ['woocommerce_cart_page_id' => 'Giỏ hàng', 'woocommerce_checkout_page_id' => 'Thanh toán', 'woocommerce_myaccount_page_id' => 'Tài khoản', 'woocommerce_shop_page_id' => 'Cửa hàng'];
    foreach ($names as $opt => $title) {
        $id = (int) get_option($opt);
        if ($id && ($p = get_post($id)) && preg_match('/^(Cart|Checkout|My account|Shop)$/i', $p->post_title)) wp_update_post(['ID' => $id, 'post_title' => $title]);
    }
    // Trang chính sách bảo mật của WordPress trỏ về trang tiếng Việt của plugin.
    if ($p = get_page_by_path('chinh-sach-bao-mat')) update_option('wp_page_for_privacy_policy', $p->ID);
});

// ---------------- SEO chung ----------------

/** Trang giao dịch, cá nhân: không đưa vào chỉ mục. */
function tvn_is_private_page() {
    if (function_exists('is_cart') && (is_cart() || is_checkout() || is_account_page())) return true;
    if (function_exists('is_shop') && is_shop()) return true;
    $id = get_queried_object_id();
    if (!$id) return false;
    if (in_array($id, [(int) get_option('tvn_page_book'), (int) get_option('tvn_page_lookup')], true)) return true;
    // Trang kết quả tìm (?tim=1) trùng nội dung vô hạn: không index, trang chặng mới là trang đích.
    return $id === (int) get_option('tvn_page_search') && !empty($_GET['tim']);
}

add_filter('wp_robots', function ($r) {
    if (tvn_is_private_page()) { $r['noindex'] = true; $r['nofollow'] = true; unset($r['max-image-preview']); }
    return $r;
});
add_filter('wp_sitemaps_posts_query_args', function ($args, $type) {
    if ($type !== 'page') return $args;
    $ex = array_filter([(int) get_option('tvn_page_book'), (int) get_option('tvn_page_lookup'), (int) get_option('woocommerce_cart_page_id'), (int) get_option('woocommerce_checkout_page_id'), (int) get_option('woocommerce_myaccount_page_id'), (int) get_option('woocommerce_shop_page_id')]);
    $args['post__not_in'] = array_merge($args['post__not_in'] ?? [], $ex);
    return $args;
}, 10, 2);

function tvn_meta_description() {
    if (is_front_page()) return 'Đặt vé máy bay nội địa: so sánh giá Vietnam Airlines, Vietjet, Bamboo, Vietravel; xem hành lý và điều kiện vé, giữ chỗ trước rồi thanh toán, nhận vé điện tử qua email.';
    if (is_singular()) {
        $id = get_queried_object_id();
        if ($id === (int) get_option('tvn_page_search')) return 'Tìm và so sánh chuyến bay nội địa theo ngày, xem giá tổng cho cả đoàn, hành lý và điều kiện đổi, hoàn trước khi giữ chỗ.';
        $ex = wp_strip_all_tags((string) get_the_excerpt($id));
        if ($ex === '') $ex = wp_trim_words(wp_strip_all_tags(strip_shortcodes((string) get_post_field('post_content', $id))), 30, '…');
        return $ex;
    }
    return '';
}

add_action('wp_head', function () {
    if (is_404()) return;
    $route = function_exists('tvn_current_route') ? tvn_current_route() : null;
    $title = $route ? tvn_route_title($route) : wp_get_document_title();
    $desc = $route ? '' : tvn_meta_description(); // trang chặng tự in mô tả riêng
    $url = $route ? home_url('/' . tvn_search_page_path() . '/' . $route[2] . '/') : (is_front_page() ? home_url('/') : (string) get_permalink());
    if ($desc !== '') echo '<meta name="description" content="' . esc_attr($desc) . '">' . "\n";
    echo '<meta property="og:site_name" content="TicketVietnam">' . "\n";
    echo '<meta property="og:locale" content="vi_VN">' . "\n";
    echo '<meta property="og:type" content="website">' . "\n";
    if (!$route) echo '<meta property="og:title" content="' . esc_attr($title) . '">' . "\n";
    if ($desc !== '') echo '<meta property="og:description" content="' . esc_attr($desc) . '">' . "\n";
    if ($url) echo '<meta property="og:url" content="' . esc_url($url) . '">' . "\n";
    echo '<meta name="theme-color" content="#234b7d">' . "\n";
    if (is_front_page()) {
        $b = tvn_business();
        $org = array_filter([
            '@type' => 'TravelAgency', '@id' => home_url('/#org'), 'name' => $b['brand'] ?: 'TicketVietnam',
            'legalName' => $b['legal_name'] ?: null, 'url' => home_url('/'), 'telephone' => $b['phone'] ?: null,
            'email' => $b['email'] ?: null, 'taxID' => $b['tax_code'] ?: null,
            'address' => $b['address'] ? ['@type' => 'PostalAddress', 'streetAddress' => $b['address'], 'addressCountry' => 'VN'] : null,
            'areaServed' => 'VN',
        ]);
        $site = ['@type' => 'WebSite', '@id' => home_url('/#web'), 'url' => home_url('/'), 'name' => 'TicketVietnam', 'inLanguage' => 'vi', 'publisher' => ['@id' => home_url('/#org')]];
        echo '<script type="application/ld+json">' . wp_json_encode(['@context' => 'https://schema.org', '@graph' => [$org, $site]], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . '</script>' . "\n";
    }
}, 4);

add_filter('pre_get_document_title', function ($t) {
    if (is_front_page()) return 'Vé máy bay nội địa: giữ chỗ trước, thanh toán sau | TicketVietnam';
    if (is_404()) return 'Không tìm thấy trang – ' . get_bloginfo('name');
    return $t;
});
