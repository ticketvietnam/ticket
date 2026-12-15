<?php
/**
 * Trang chặng SEO /ve-may-bay/<slug>/ (40 chặng trong routes.php), chép nội dung từ bản Next.js:
 * tiêu đề, đường dẫn, ô tìm điền sẵn, thông tin chặng, giá các ngày tới, câu hỏi thường gặp (JSON-LD), chặng liên quan.
 * Chạy trên chính trang tìm vé (tvn_page_search) qua query var tvn_chang; slug lạ có "-di-" trả 404.
 */
if (!defined('ABSPATH')) exit;

function tvn_route_pages_enabled() { return true; }

function tvn_search_page_path() {
    $id = (int) get_option('tvn_page_search');
    return $id ? get_page_uri($id) : 've-may-bay';
}

add_action('init', function () {
    add_rewrite_tag('%tvn_chang%', '([a-z0-9-]+)');
    add_rewrite_rule('^' . preg_quote(tvn_search_page_path(), '#') . '/([a-z0-9-]+-di-[a-z0-9-]+)/?$', 'index.php?pagename=' . tvn_search_page_path() . '&tvn_chang=$matches[1]', 'top');
});

/** Đổi quy tắc đường dẫn thì phải làm mới (một lần khi nâng cấp giao diện). */
add_action('tvn_ui_upgrade', function () { flush_rewrite_rules(false); });

/** Chặng đang xem: [from, to, slug] hoặc null. */
function tvn_current_route() {
    $slug = (string) get_query_var('tvn_chang');
    if ($slug === '') return null;
    $r = tvn_routes()[$slug] ?? null;
    return $r ? [$r[0], $r[1], $slug] : null;
}

add_action('template_redirect', function () {
    if (get_query_var('tvn_chang') !== '' && !tvn_current_route()) {
        global $wp_query;
        $wp_query->set_404();
        status_header(404);
        nocache_headers();
    }
});

function tvn_route_title($r) { return 'Vé máy bay ' . tvn_route_city($r[0]) . ' đi ' . tvn_route_city($r[1]); }

add_filter('document_title_parts', function ($t) {
    if ($r = tvn_current_route()) $t['title'] = tvn_route_title($r);
    return $t;
});
add_filter('the_title', function ($title, $id = 0) {
    if (!is_admin() && $id && (int) $id === (int) get_queried_object_id() && ($r = tvn_current_route())) return tvn_route_title($r);
    return $title;
}, 10, 2);
add_filter('get_canonical_url', function ($url) {
    if ($r = tvn_current_route()) return home_url('/' . tvn_search_page_path() . '/' . $r[2] . '/');
    return $url;
});
add_action('wp_head', function () {
    if (!($r = tvn_current_route())) return;
    $a = tvn_route_city($r[0]); $b = tvn_route_city($r[1]);
    $desc = "Đặt vé máy bay $a ({$r[0]}) đi $b ({$r[1]}): so giá các hãng, xem hành lý và điều kiện vé, giữ chỗ trước rồi thanh toán, nhận vé điện tử qua email.";
    echo '<meta name="description" content="' . esc_attr($desc) . '">' . "\n";
    echo '<meta property="og:title" content="' . esc_attr(tvn_route_title($r)) . '">' . "\n";
}, 3);

function tvn_distance_round($from, $to) {
    $ap = tvn_airports();
    if (!isset($ap[$from], $ap[$to])) return 0;
    [, , $la1, $lo1] = $ap[$from]; [, , $la2, $lo2] = $ap[$to];
    $r = fn($d) => $d * M_PI / 180;
    $h = sin($r($la2 - $la1) / 2) ** 2 + cos($r($la1)) * cos($r($la2)) * sin($r($lo2 - $lo1) / 2) ** 2;
    return (int) round(2 * 6371 * asin(sqrt($h)) / 10) * 10;
}
function tvn_est_minutes($km) { return (int) round((($km / 750) * 60 + 25) / 5) * 5; }
function tvn_minutes_label($m) { $h = intdiv($m, 60); $m %= 60; return !$h ? "$m phút" : ($m ? "$h giờ $m phút" : "$h giờ"); }

function tvn_route_faq($from, $to) {
    $A = tvn_route_city($from); $B = tvn_route_city($to);
    $names = tvn_airport_names();
    $km = tvn_distance_round($from, $to);
    $out = [];
    if ($km) $out[] = ["Bay từ $A đến $B mất bao lâu?", "Chuyến bay thẳng $A đi $B mất khoảng " . tvn_minutes_label(tvn_est_minutes($km)) . ', ước tính theo khoảng cách đường bay khoảng ' . number_format($km, 0, ',', '.') . ' km. Giờ cất cánh, hạ cánh chính xác hiện ở từng chuyến khi bạn tìm.'];
    $out[] = ["Chuyến bay đến $B hạ cánh ở sân bay nào?", "$B có sân bay " . ($names[$to] ?? $to) . ", mã $to. Chuyến bay từ $A cất cánh tại sân bay " . ($names[$from] ?? $from) . " ($from)."];
    $out[] = ["Vé máy bay $A đi $B được mang bao nhiêu hành lý?", 'Hành lý xách tay và ký gửi tùy hãng bay và hạng vé. Khi chọn chuyến, bạn xem mức hành lý và điều kiện đổi, hoàn của vé trước khi giữ chỗ.'];
    $out[] = ["Làm sao tìm vé $A đi $B giá tốt?", 'Đặt sớm và linh hoạt ngày bay. Trang kết quả có dải ngày để so giá các ngày lân cận, sắp xếp theo giá thấp nhất và lọc theo hãng, giờ bay.'];
    $out[] = ['Tôi thanh toán khi nào?', 'Bạn giữ chỗ trước và thanh toán trong thời hạn giữ chỗ ghi trên trang đặt chỗ. Vé điện tử được gửi qua email sau khi xuất vé.'];
    return $out;
}

/** Nội dung trang chặng (gọi từ [tvn_search] khi có tvn_chang). */
function tvn_route_page($r) {
    [$from, $to] = $r;
    $A = tvn_route_city($from); $B = tvn_route_city($to);
    $names = tvn_airport_names();
    $km = tvn_distance_round($from, $to);
    $faq = tvn_route_faq($from, $to);
    $q = ['tu' => $from, 'den' => $to, 'di' => wp_date('Y-m-d', time() + 7 * DAY_IN_SECONDS), 've' => '', 'nl' => 1, 'te' => 0, 'eb' => 0];
    $search = tvn_page_url('tvn_page_search');
    $rev = tvn_route_slug($to, $from);
    $sameFrom = array_filter(tvn_routes(), fn($x, $s) => $x[0] === $from && $s !== $r[2], ARRAY_FILTER_USE_BOTH);
    $sameTo = array_filter(tvn_routes(), fn($x, $s) => $x[1] === $to && $s !== $r[2], ARRAY_FILTER_USE_BOTH);
    ob_start(); ?>
    <nav class="tvn-crumb" aria-label="Đường dẫn"><a href="<?php echo esc_url(home_url('/')); ?>">Trang chủ</a> › <a href="<?php echo esc_url($search); ?>">Vé máy bay</a> › <span aria-current="page"><?php echo esc_html("$A đi $B"); ?></span></nav>
    <p class="tvn-route-sub"><?php echo esc_html(($names[$from] ?? $from) . " ($from) → " . ($names[$to] ?? $to) . " ($to)" . ($km ? ' · khoảng ' . number_format($km, 0, ',', '.') . ' km' : '')); ?></p>
    <?php echo tvn_search_form($q); ?>
    <section class="tvn-sec2">
      <h2>Giá vé <?php echo esc_html("$A đi $B"); ?> các ngày tới</h2>
      <?php echo tvn_date_strip($q); ?>
      <p class="tvn-note"><?php echo tvn_icon('info', 14); ?> Giá thấp nhất một chiều cho 1 người lớn, đã gồm phí dịch vụ. Bấm một ngày để xem chuyến.</p>
    </section>
    <section class="tvn-sec2">
      <h2>Thông tin chặng bay</h2>
      <dl class="tvn-facts2">
        <div><dt>Sân bay đi</dt><dd><?php echo esc_html(($names[$from] ?? $from) . ", $A ($from)"); ?></dd></div>
        <div><dt>Sân bay đến</dt><dd><?php echo esc_html(($names[$to] ?? $to) . ", $B ($to)"); ?></dd></div>
        <?php if ($km): ?>
        <div><dt>Khoảng cách đường bay</dt><dd>Khoảng <?php echo esc_html(number_format($km, 0, ',', '.')); ?> km</dd></div>
        <div><dt>Thời gian bay thẳng</dt><dd>Khoảng <?php echo esc_html(tvn_minutes_label(tvn_est_minutes($km))); ?> (ước tính)</dd></div>
        <?php endif; ?>
      </dl>
      <p class="tvn-prose">Chọn ngày bay và số hành khách ở ô tìm phía trên để xem các chuyến <?php echo esc_html("$A đi $B"); ?> còn chỗ, giờ bay, hành lý và điều kiện vé của từng hãng. Bạn giữ chỗ trước, thanh toán trong thời hạn giữ chỗ, vé điện tử được gửi về email sau khi xuất vé.<?php if ($rev): ?> Cần chiều ngược lại? Xem <a href="<?php echo esc_url(tvn_route_url($to, $from)); ?>">vé máy bay <?php echo esc_html("$B đi $A"); ?></a>.<?php endif; ?></p>
    </section>
    <section class="tvn-sec2">
      <h2>Câu hỏi thường gặp</h2>
      <div class="tvn-faq2"><?php foreach ($faq as [$qq, $a]): ?><details><summary><?php echo esc_html($qq) . tvn_icon('chevron-down', 18); ?></summary><p><?php echo esc_html($a); ?></p></details><?php endforeach; ?></div>
    </section>
    <?php foreach ([["Chặng bay khác từ $A", $sameFrom], ["Chặng bay khác đến $B", $sameTo]] as [$h, $list]): if (!$list) continue; ?>
    <section class="tvn-sec2"><h2><?php echo esc_html($h); ?></h2><ul class="tvn-rlinks">
      <?php foreach ($list as $s => [$f, $t]): ?><li><a href="<?php echo esc_url(tvn_route_url($f, $t)); ?>"><?php echo esc_html(tvn_route_city($f) . ' đi ' . tvn_route_city($t)); ?></a></li><?php endforeach; ?>
    </ul></section>
    <?php endforeach;
    $url = home_url('/' . tvn_search_page_path() . '/' . $r[2] . '/');
    $ld = [
        ['@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => [
            ['@type' => 'ListItem', 'position' => 1, 'name' => 'Trang chủ', 'item' => home_url('/')],
            ['@type' => 'ListItem', 'position' => 2, 'name' => 'Vé máy bay', 'item' => $search],
            ['@type' => 'ListItem', 'position' => 3, 'name' => "$A đi $B", 'item' => $url],
        ]],
        ['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(fn($x) => ['@type' => 'Question', 'name' => $x[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $x[1]]], $faq)],
    ]; ?>
    <script type="application/ld+json"><?php echo wp_json_encode($ld, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG); ?></script>
    <?php return ob_get_clean();
}

/** Sơ đồ trang: thêm 40 trang chặng (chỉ có hiệu lực khi site cho phép lập chỉ mục). */
add_action('init', function () {
    if (!function_exists('wp_register_sitemap_provider') || !class_exists('WP_Sitemaps_Provider')) return;
    if (!class_exists('TVN_Route_Sitemap')) {
        class TVN_Route_Sitemap extends WP_Sitemaps_Provider {
            public function __construct() { $this->name = 'tvnchang'; $this->object_type = 'tvnchang'; }
            public function get_url_list($page_num, $object_subtype = '') {
                if ($page_num > 1) return [];
                return array_map(fn($s) => ['loc' => home_url('/' . tvn_search_page_path() . '/' . $s . '/')], array_keys(tvn_routes()));
            }
            public function get_max_num_pages($object_subtype = '') { return 1; }
        }
    }
    wp_register_sitemap_provider('tvnchang', new TVN_Route_Sitemap());
}, 20);

/** Trang 404 riêng (giữ đầu/chân trang của site). */
add_filter('template_include', function ($tpl) {
    return is_404() ? plugin_dir_path(__DIR__) . 'templates/404.php' : $tpl;
}, 99);
