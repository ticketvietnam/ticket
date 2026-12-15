<?php
/**
 * Ô tìm chuyến kiểu ứng dụng. Không có JS: các ô chọn/ngày/số gốc vẫn dùng được.
 * Có JS (assets/tvn-search.js): ô sân bay có gợi ý, lịch 2 tháng, bảng chọn hành khách, bảng trượt trên di động.
 */
if (!defined('ABSPATH')) exit;

function tvn_airport_names() {
    return [
        'HAN' => 'Nội Bài', 'SGN' => 'Tân Sơn Nhất', 'DAD' => 'Đà Nẵng', 'CXR' => 'Cam Ranh', 'PQC' => 'Phú Quốc',
        'HPH' => 'Cát Bi', 'VII' => 'Vinh', 'HUI' => 'Phú Bài', 'VCA' => 'Cần Thơ', 'DLI' => 'Liên Khương',
        'BMV' => 'Buôn Ma Thuột', 'UIH' => 'Phù Cát', 'THD' => 'Thọ Xuân', 'VDO' => 'Vân Đồn', 'VCS' => 'Côn Đảo',
        'BKK' => 'Suvarnabhumi', 'SIN' => 'Changi', 'ICN' => 'Incheon',
    ];
}

function tvn_country_names() {
    return ['VN' => 'Việt Nam', 'TH' => 'Thái Lan', 'SG' => 'Singapore', 'KR' => 'Hàn Quốc'];
}

function tvn_pax_label($nl, $te, $eb) {
    $p = [$nl . ' người lớn'];
    if ($te) $p[] = $te . ' trẻ em';
    if ($eb) $p[] = $eb . ' em bé';
    return implode(', ', $p);
}

function tvn_search_form($q, $compact = false) {
    $ap = tvn_airports();
    $names = tvn_airport_names();
    $countries = tvn_country_names();
    $dir = plugin_dir_path(__DIR__);
    wp_enqueue_script('tvn-search', plugins_url('assets/tvn-search.js', __DIR__), [], (string) filemtime($dir . 'assets/tvn-search.js'), ['in_footer' => true, 'strategy' => 'defer']);
    $data = ['airports' => [], 'today' => wp_date('Y-m-d'), 'max' => wp_date('Y-m-d', time() + 364 * DAY_IN_SECONDS)];
    foreach ($ap as $c => $a) $data['airports'][] = ['c' => $c, 'n' => $a[0], 'a' => $names[$c] ?? '', 'k' => $countries[$a[1]] ?? $a[1], 'vn' => $a[1] === 'VN'];
    $opts = function ($sel) use ($ap) {
        $h = '';
        foreach ($ap as $code => $a) $h .= sprintf('<option value="%s"%s>%s (%s)</option>', esc_attr($code), selected($sel, $code, false), esc_html($a[0]), esc_html($code));
        return $h;
    };
    $round = $q['ve'] !== '';
    ob_start(); ?>
    <form class="tvn-search tvn-sx<?php echo $compact ? ' is-compact' : ''; ?>" method="get" action="<?php echo esc_url(tvn_page_url('tvn_page_search')); ?>" data-tvn-search>
        <div class="tvn-sx-trip" role="radiogroup" aria-label="Loại hành trình">
            <label><input type="radio" name="loai" value="1"<?php checked(!$round); ?>><span>Một chiều</span></label>
            <label><input type="radio" name="loai" value="2"<?php checked($round); ?>><span>Khứ hồi</span></label>
        </div>
        <div class="tvn-sx-row">
            <div class="tvn-sx-od">
                <label class="tvn-sx-f" data-field="tu"><span class="tvn-sx-l"><?php echo tvn_icon('plane-takeoff', 16); ?> Từ</span><select name="tu"><?php echo $opts($q['tu']); ?></select></label>
                <button type="button" class="tvn-sx-swap" aria-label="Đổi điểm đi và điểm đến"><?php echo tvn_icon('arrow-left-right', 18); ?></button>
                <label class="tvn-sx-f" data-field="den"><span class="tvn-sx-l"><?php echo tvn_icon('plane-landing', 16); ?> Đến</span><select name="den"><?php echo $opts($q['den']); ?></select></label>
            </div>
            <div class="tvn-sx-dates">
                <label class="tvn-sx-f" data-field="di"><span class="tvn-sx-l"><?php echo tvn_icon('calendar', 16); ?> Ngày đi</span><input type="date" name="di" value="<?php echo esc_attr($q['di']); ?>" min="<?php echo esc_attr($data['today']); ?>" max="<?php echo esc_attr($data['max']); ?>" required></label>
                <label class="tvn-sx-f tvn-sx-ret" data-field="ve"><span class="tvn-sx-l"><?php echo tvn_icon('calendar', 16); ?> Ngày về</span><input type="date" name="ve" value="<?php echo esc_attr($q['ve']); ?>" min="<?php echo esc_attr($data['today']); ?>" max="<?php echo esc_attr($data['max']); ?>"></label>
            </div>
            <div class="tvn-sx-f tvn-sx-pax" data-field="pax">
                <span class="tvn-sx-l"><?php echo tvn_icon('users', 16); ?> Hành khách</span>
                <div class="tvn-sx-paxn">
                    <label>Người lớn<input type="number" name="nl" min="1" max="9" value="<?php echo (int) $q['nl']; ?>"></label>
                    <label>Trẻ em<input type="number" name="te" min="0" max="8" value="<?php echo (int) $q['te']; ?>"></label>
                    <label>Em bé<input type="number" name="eb" min="0" max="4" value="<?php echo (int) $q['eb']; ?>"></label>
                </div>
            </div>
            <button type="submit" name="tim" value="1" class="tvn-sx-go"><?php echo tvn_icon('search', 20); ?><span>Tìm chuyến bay</span></button>
        </div>
        <script type="application/json" class="tvn-sx-data"><?php echo wp_json_encode($data, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG); ?></script>
    </form>
    <?php return ob_get_clean();
}
