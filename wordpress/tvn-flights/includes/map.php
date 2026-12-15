<?php
/**
 * [tvn_map]: bản đồ khám phá chặng bay.
 * Dựng trên cùng nền với plugin Wayfold Itinerary Maps: MapLibre GL JS 5.14.0 (vendor/) và kiểu bản đồ
 * Travel của Wayfold (assets/travel-style.json, phỏng theo OpenFreeMap Liberty), đổi màu theo bản demo GitHub.
 * Giá lấy từ dữ liệu mẫu: thấp nhất 1 người lớn, khởi hành sau 7 ngày.
 */
if (!defined('ABSPATH')) exit;

function tvn_map_data(array $origins) {
    $ap = tvn_airports();
    $date = wp_date('Y-m-d', time() + 7 * DAY_IN_SECONDS);
    $key = 'tvn_map_' . md5(implode(',', $origins) . $date);
    $cached = get_transient($key);
    if ($cached) return $cached;
    $out = ['date' => $date, 'airports' => [], 'fares' => []];
    foreach ($ap as $code => $a) {
        if ($a[1] !== 'VN') continue;
        $out['airports'][$code] = ['name' => $a[0], 'lat' => $a[2], 'lng' => $a[3]];
    }
    foreach ($origins as $o) {
        $out['fares'][$o] = [];
        foreach ($out['airports'] as $d => $_) {
            if ($d === $o) continue;
            $offers = tvn_mock_search($o, $d, $date, null, 1, 0, 0);
            if (!$offers) continue;
            $out['fares'][$o][$d] = [
                'price' => (int) $offers[0]['total'],
                'label' => tvn_money($offers[0]['total']),
                'url' => add_query_arg(['tu' => $o, 'den' => $d, 'di' => $date, 'nl' => 1, 'tim' => 1], tvn_page_url('tvn_page_search')),
            ];
        }
        uasort($out['fares'][$o], fn($x, $y) => $x['price'] <=> $y['price']);
    }
    set_transient($key, $out, HOUR_IN_SECONDS);
    return $out;
}

add_shortcode('tvn_map', function ($atts) {
    $atts = shortcode_atts(['origins' => 'HAN,SGN,DAD', 'lazy' => ''], $atts);
    $lazy = (bool) $atts['lazy'];
    $origins = array_values(array_filter(array_map('trim', explode(',', strtoupper($atts['origins']))), fn($c) => isset(tvn_airports()[$c])));
    if (!$origins) return '';
    $base = plugin_dir_url(__DIR__);
    $dir = plugin_dir_path(__DIR__);
    $css = $base . 'vendor/maplibre/maplibre-gl.css?ver=5.14.0';
    $lib = $base . 'vendor/maplibre/maplibre-gl.js?ver=5.14.0';
    $app = $base . 'assets/tvn-map.js?ver=' . filemtime($dir . 'assets/tvn-map.js');
    // lazy: trang chủ chỉ nạp MapLibre (~1 MB) khi khách bấm "Xem trên bản đồ".
    if (!$lazy) {
        wp_enqueue_style('tvn-maplibre', $base . 'vendor/maplibre/maplibre-gl.css', [], '5.14.0');
        wp_enqueue_script('tvn-maplibre', $base . 'vendor/maplibre/maplibre-gl.js', [], '5.14.0', true);
        wp_enqueue_script('tvn-map', $base . 'assets/tvn-map.js', ['tvn-maplibre'], (string) filemtime($dir . 'assets/tvn-map.js'), true);
    }
    $data = tvn_map_data($origins);
    $data['origins'] = $origins;
    $data['style'] = $base . 'assets/travel-style.json?ver=' . filemtime($dir . 'assets/travel-style.json');
    $ap = tvn_airports();
    ob_start(); ?>
    <div class="tvn-map" data-tvn-map data-css="<?php echo esc_url($css); ?>" data-lib="<?php echo esc_url($lib); ?>" data-app="<?php echo esc_url($app); ?>">
        <div class="tvn-map-panel">
            <div class="tvn-map-origins" role="group" aria-label="Bay từ">
                <span>Bay từ</span>
                <?php foreach ($origins as $i => $o): ?>
                    <button type="button" data-origin="<?php echo esc_attr($o); ?>" aria-pressed="<?php echo $i === 0 ? 'true' : 'false'; ?>"><?php echo esc_html($ap[$o][0]); ?></button>
                <?php endforeach; ?>
            </div>
            <ol class="tvn-map-list" aria-live="polite"></ol>
            <p class="tvn-map-note">Giá thấp nhất 1 người lớn, ngày <?php echo esc_html(wp_date('d/m/Y', strtotime($data['date']))); ?>. Bấm để xem chuyến.</p>
        </div>
        <div class="tvn-map-canvas" role="region" aria-label="Bản đồ chặng bay"></div>
        <script type="application/json" class="tvn-map-data"><?php echo wp_json_encode($data, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG); ?></script>
    </div>
    <?php
    return ob_get_clean();
});
