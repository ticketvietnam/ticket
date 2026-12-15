<?php
/**
 * Danh mục chặng bay nội địa có trang riêng /ve-may-bay/<slug>/ (cho tìm kiếm Google).
 * Chép từ bản Next.js (src/lib/flights/routes.ts): 20 cặp, mỗi cặp hai chiều = 40 chặng, cùng slug.
 * Chỉ là danh mục trang nội dung: có chuyến hay không vẫn do kết quả tìm.
 */
if (!defined('ABSPATH')) exit;

function tvn_route_pairs() {
    return [
        ['HAN', 'SGN'], ['HAN', 'DAD'], ['SGN', 'DAD'], ['HAN', 'PQC'], ['SGN', 'PQC'],
        ['HAN', 'CXR'], ['SGN', 'CXR'], ['HAN', 'DLI'], ['SGN', 'DLI'], ['SGN', 'HPH'],
        ['SGN', 'VII'], ['SGN', 'HUI'], ['HAN', 'HUI'], ['SGN', 'THD'], ['SGN', 'VDO'],
        ['SGN', 'UIH'], ['HAN', 'UIH'], ['HAN', 'VCA'], ['HAN', 'BMV'], ['SGN', 'VCS'],
    ];
}

/** Tên thành phố dùng trong slug và tiêu đề (giống bản Next.js: VDO là Quảng Ninh). */
function tvn_route_city($code) {
    $over = ['VDO' => 'Quảng Ninh'];
    if (isset($over[$code])) return $over[$code];
    $ap = tvn_airports();
    return $ap[$code][0] ?? $code;
}

function tvn_slugify($s) {
    $s = remove_accents(str_replace(['đ', 'Đ'], 'd', $s));
    $s = strtolower(preg_replace('/[^A-Za-z0-9]+/', ' ', $s));
    return str_replace(' ', '-', trim(preg_replace('/\s+/', ' ', $s)));
}

/** Danh sách 40 chặng: slug => [from, to]. */
function tvn_routes() {
    static $out = null;
    if ($out !== null) return $out;
    $out = [];
    foreach (tvn_route_pairs() as [$a, $b]) {
        foreach ([[$a, $b], [$b, $a]] as [$f, $t]) {
            $out[tvn_slugify(tvn_route_city($f)) . '-di-' . tvn_slugify(tvn_route_city($t))] = [$f, $t];
        }
    }
    return $out;
}

function tvn_route_slug($from, $to) {
    foreach (tvn_routes() as $slug => [$f, $t]) if ($f === $from && $t === $to) return $slug;
    return '';
}

/** Đường dẫn trang chặng nếu có, nếu không thì về trang tìm với điều kiện điền sẵn. */
function tvn_route_url($from, $to) {
    $slug = tvn_route_slug($from, $to);
    if ($slug && function_exists('tvn_route_pages_enabled') && tvn_route_pages_enabled()) {
        return home_url('/ve-may-bay/' . $slug . '/');
    }
    return add_query_arg(['tu' => $from, 'den' => $to], tvn_page_url('tvn_page_search'));
}

/**
 * Giá thấp nhất một chiều cho 1 người lớn, khởi hành sau $days ngày.
 * Chế độ thật: không gọi Tripota chỉ để trang trí (tỉ lệ tra/đặt bị giới hạn); chỉ dùng giá đã nhớ từ lượt tìm của khách.
 * Trả về ['price' => int, 'date' => Y-m-d, 'at' => timestamp] hoặc null.
 */
function tvn_route_min_price($from, $to, $days = 7) {
    $date = wp_date('Y-m-d', time() + $days * DAY_IN_SECONDS);
    $key = 'tvn_rmin_' . $from . $to . $date;
    $hit = get_transient($key);
    if (is_array($hit)) return $hit;
    $price = 0;
    if (tvn_tp_mode() === 'live') {
        $price = (int) get_transient('tvn_route_min_' . $from . $to . $date);
        if (!$price) return null;
    } else {
        $offers = tvn_mock_search($from, $to, $date, null, 1, 0, 0);
        if (!$offers) return null;
        $price = (int) tvn_apply_fee($offers[0], tvn_fee_rules())['total'];
    }
    $hit = ['price' => $price, 'date' => $date, 'at' => time()];
    set_transient($key, $hit, HOUR_IN_SECONDS);
    return $hit;
}
