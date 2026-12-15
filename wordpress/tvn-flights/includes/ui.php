<?php
/**
 * Bộ nhận diện dùng chung: biểu tượng (Lucide, ISC), thông tin doanh nghiệp, đầu trang và chân trang riêng của
 * TicketVietnam (thay đầu/chân trang của theme), trang pháp lý, nâng cấp phiên bản.
 */
if (!defined('ABSPATH')) exit;

function tvn_icon($name, $size = 20, $class = '') {
    static $icons = [
        'plane' => '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
        'plane-takeoff' => '<path d="M2 22h20"/><path d="M6.36 17.4 4 17l-2-4 1.1-.55a2 2 0 0 1 1.8 0l.17.1a2 2 0 0 0 1.8 0L8 12 5 6l.9-.45a2 2 0 0 1 2.09.2l4.02 3a2 2 0 0 0 2.1.2l4.19-2.06a2.41 2.41 0 0 1 1.73-.17L21 7a1.4 1.4 0 0 1 .87 1.99l-.38.76c-.23.46-.6.84-1.07 1.08L7.58 17.2a2 2 0 0 1-1.22.18Z"/>',
        'plane-landing' => '<path d="M2 22h20"/><path d="M3.77 10.77 2 9l2-4.5 1.1.55c.55.28.9.84.9 1.45s.35 1.17.9 1.45L8 8.5l3-6 1.05.53a2 2 0 0 1 1.09 1.52l.72 5.4a2 2 0 0 0 1.09 1.52l4.4 2.2c.42.22.78.55 1.01.96l.6 1.03c.49.88-.06 1.98-1.06 2.1l-1.18.15c-.47.06-.95-.02-1.37-.24L4.29 11.15a2 2 0 0 1-.52-.38Z"/>',
        'search' => '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
        'calendar' => '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
        'users' => '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
        'arrow-left-right' => '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
        'arrow-right' => '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
        'shield-check' => '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
        'clock' => '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
        'credit-card' => '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>',
        'refresh-ccw' => '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
        'headphones' => '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
        'map-pin' => '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
        'chevron-down' => '<path d="m6 9 6 6 6-6"/>',
        'chevron-left' => '<path d="m15 18-6-6 6-6"/>',
        'chevron-right' => '<path d="m9 18 6-6-6-6"/>',
        'check' => '<path d="M20 6 9 17l-5-5"/>',
        'x' => '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        'mail' => '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
        'phone' => '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
        'map' => '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
        'menu' => '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
        'ticket' => '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
        'circle-help' => '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
        'luggage' => '<path d="M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2"/><path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14"/><path d="M10 20h4"/><circle cx="16" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>',
        'briefcase' => '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
        'sun' => '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
        'sunrise' => '<path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
        'sunset' => '<path d="M12 10V2"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m16 6-4 4-4-4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
        'moon' => '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
        'sliders-horizontal' => '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
        'info' => '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
        'timer' => '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
        'qr-code' => '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
        'file-text' => '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
        'minus' => '<path d="M5 12h14"/>',
        'plus' => '<path d="M5 12h14"/><path d="M12 5v14"/>',
        'building-2' => '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
        'badge-check' => '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
    ];
    if (!isset($icons[$name])) return '';
    return sprintf('<svg class="tvn-i %s" width="%d" height="%d" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">%s</svg>', esc_attr($class), $size, $size, $icons[$name]);
}

/* ---------- Thông tin doanh nghiệp (bắt buộc công khai trên website TMĐT) ---------- */

function tvn_business_fields() {
    return [
        'legal_name' => 'Tên doanh nghiệp (theo ĐKKD)',
        'brand' => 'Tên thương mại / website',
        'tax_code' => 'Mã số doanh nghiệp / mã số thuế',
        'license' => 'Nơi cấp, ngày cấp ĐKKD',
        'address' => 'Địa chỉ trụ sở',
        'representative' => 'Người đại diện theo pháp luật',
        'phone' => 'Điện thoại / hotline',
        'email' => 'Email liên hệ, khiếu nại',
        'hours' => 'Giờ hỗ trợ',
        'dpo' => 'Đầu mối bảo vệ dữ liệu cá nhân (email)',
        'moit_url' => 'Link xác nhận thông báo website với Bộ Công Thương',
    ];
}

function tvn_business($field = null) {
    $b = wp_parse_args(get_option('tvn_business', []), array_fill_keys(array_keys(tvn_business_fields()), ''));
    return $field ? trim((string) ($b[$field] ?? '')) : $b;
}

/** Chỉ nhận link https tới online.gov.vn hoặc moit.gov.vn. */
function tvn_moit_url() {
    $u = tvn_business('moit_url');
    $h = (string) wp_parse_url($u, PHP_URL_HOST);
    return (str_starts_with($u, 'https://') && preg_match('/(^|\.)(online|moit)\.gov\.vn$/', $h)) ? $u : '';
}

function tvn_business_value($field) {
    $v = tvn_business($field);
    if ($v === '') return '<span class="tvn-muted">Đang cập nhật</span>';
    if ($field === 'phone') return '<a href="tel:' . esc_attr(preg_replace('/[^\d+]/', '', $v)) . '">' . esc_html($v) . '</a>';
    if ($field === 'email' || $field === 'dpo') return '<a href="mailto:' . esc_attr($v) . '">' . esc_html($v) . '</a>';
    if ($field === 'moit_url') return ($u = tvn_moit_url()) ? '<a href="' . esc_url($u) . '" rel="noopener">Xem xác nhận</a>' : '<span class="tvn-muted">Đang cập nhật</span>';
    return esc_html($v);
}

/** [tvn_business] cả bảng, [tvn_business field="email"] một giá trị. Trường trống hiện "Đang cập nhật", không bịa. */
add_shortcode('tvn_business', function ($atts) {
    $atts = shortcode_atts(['field' => ''], $atts);
    if ($atts['field']) return tvn_business_value($atts['field']);
    $h = '<dl class="tvn-facts">';
    foreach (tvn_business_fields() as $k => $label) $h .= '<dt>' . esc_html($label) . '</dt><dd>' . tvn_business_value($k) . '</dd>';
    return $h . '</dl>';
});

add_action('tvn_settings_extra', function () {
    if (!current_user_can('tvn_system')) return;
    $b = tvn_business(); ?>
    <h2 id="doanh-nghiep">Thông tin doanh nghiệp</h2>
    <p class="description">Hiện ở chân mọi trang và trang Thông tin doanh nghiệp. Trường trống hiện "Đang cập nhật".</p>
    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
        <input type="hidden" name="action" value="tvn_business"><?php wp_nonce_field('tvn_business'); ?>
        <table class="form-table">
        <?php foreach (tvn_business_fields() as $k => $label): ?>
            <tr><th><label for="tvn-b-<?php echo $k; ?>"><?php echo esc_html($label); ?></label></th><td><input class="regular-text" id="tvn-b-<?php echo $k; ?>" name="b[<?php echo $k; ?>]" value="<?php echo esc_attr($b[$k]); ?>"></td></tr>
        <?php endforeach; ?>
            <tr><th>Đầu trang và chân trang riêng</th><td><label><input type="checkbox" name="chrome" value="yes" <?php checked(get_option('tvn_site_chrome', 'yes'), 'yes'); ?>> Dùng đầu/chân trang TicketVietnam thay cho của theme</label></td></tr>
        </table>
        <?php submit_button('Lưu thông tin doanh nghiệp'); ?>
    </form>
<?php });

add_action('admin_post_tvn_business', function () {
    if (!current_user_can('tvn_system') || !check_admin_referer('tvn_business')) wp_die('Không có quyền.');
    $in = wp_unslash($_POST['b'] ?? []);
    $b = [];
    foreach (tvn_business_fields() as $k => $_) $b[$k] = sanitize_text_field($in[$k] ?? '');
    $b['email'] = sanitize_email($b['email']);
    $b['dpo'] = sanitize_email($b['dpo']);
    update_option('tvn_business', $b, false);
    update_option('tvn_site_chrome', ($_POST['chrome'] ?? '') === 'yes' ? 'yes' : 'no');
    tvn_admin_back('Đã lưu thông tin doanh nghiệp.');
});

/* ---------- Đầu trang, chân trang ---------- */

function tvn_chrome_on() { return get_option('tvn_site_chrome', 'yes') === 'yes'; }

add_filter('body_class', function ($c) {
    if (tvn_chrome_on()) $c[] = 'tvn-chrome';
    if (is_front_page()) $c[] = 'tvn-front';
    // Trang ứng dụng (tìm, đặt vé, tra cứu, chặng): tiêu đề gọn, nội dung không đóng khung.
    if (is_singular() && preg_match('/\[tvn_(search|book|lookup)/', (string) get_post_field('post_content', get_queried_object_id()))) $c[] = 'tvn-app';
    // Đang xem kết quả: bỏ dải tiêu đề trang để thấy nhiều chuyến hơn.
    if (!empty($_GET['tim']) && in_array('tvn-app', $c, true)) $c[] = 'tvn-has-res';
    return $c;
});

function tvn_logo($light = false) {
    // Logo chữ tạm (chờ logo chính thức): "ticket" navy + "vietnam" xanh ngọc.
    return '<span class="tvn-logo-word">ticket<b>vietnam</b></span>';
}

function tvn_nav_links($all = false) {
    // Đầu trang máy tính: tra cứu là nút riêng bên phải; chân trang và menu di động: đủ cả ba.
    $l = [[tvn_page_url('tvn_page_search'), 'Vé máy bay']];
    if ($all) $l[] = [tvn_page_url('tvn_page_lookup'), 'Tra cứu đặt chỗ'];
    $l[] = [home_url('/#cau-hoi'), 'Hỗ trợ'];
    return $l;
}

add_action('wp_body_open', function () {
    if (!tvn_chrome_on()) return;
    $phone = tvn_business('phone');
    $over = false; // UI 2.0: đầu trang trắng 56px trên mọi trang ?>
    <header class="tvn-hd<?php echo $over ? ' is-over' : ''; ?>">
        <div class="tvn-hd-in">
            <a class="tvn-logo" href="<?php echo esc_url(home_url('/')); ?>" aria-label="TicketVietnam, về trang chủ"><?php echo tvn_logo(); ?></a>
            <nav class="tvn-nav" aria-label="Chính">
                <?php $here = (string) get_permalink(get_queried_object_id()); foreach (tvn_nav_links() as [$u, $l]): ?><a href="<?php echo esc_url($u); ?>"<?php echo $here && untrailingslashit($here) === untrailingslashit($u) ? ' aria-current="page"' : ''; ?>><?php echo esc_html($l); ?></a><?php endforeach; ?>
            </nav>
            <?php if ($phone): ?><a class="tvn-hd-phone" href="tel:<?php echo esc_attr(preg_replace('/[^\d+]/', '', $phone)); ?>" aria-label="Gọi hỗ trợ <?php echo esc_attr($phone); ?>"><?php echo tvn_icon('phone', 16); ?><span><?php echo esc_html($phone); ?></span></a><?php endif; ?>
            <a class="tvn-hd-lookup" href="<?php echo esc_url(tvn_page_url('tvn_page_lookup')); ?>"><?php echo tvn_icon('ticket', 16); ?><span>Tra cứu đặt chỗ</span></a>
            <details class="tvn-mnav">
                <summary aria-label="Mở menu"><?php echo tvn_icon('menu', 24); ?></summary>
                <div class="tvn-mnav-panel">
                    <?php foreach (tvn_nav_links(true) as [$u, $l]): ?><a href="<?php echo esc_url($u); ?>"><?php echo esc_html($l); ?></a><?php endforeach; ?>
                    <?php if ($phone): ?><a href="tel:<?php echo esc_attr(preg_replace('/[^\d+]/', '', $phone)); ?>"><?php echo tvn_icon('phone', 18); ?> <?php echo esc_html($phone); ?></a><?php endif; ?>
                </div>
            </details>
        </div>
    </header>
<?php });

/** Ghi công ảnh hiện ở chân trang. Mỗi mục: [tác giả, giấy phép, url]. */
function tvn_photo_credits() {
    // Trang chủ không còn dùng ảnh nền; ảnh điểm đến do chủ site tải lên thì khai báo nguồn qua bộ lọc này.
    return apply_filters('tvn_photo_credits', []);
}

add_action('wp_footer', function () {
    if (!tvn_chrome_on()) return;
    $b = tvn_business();
    $legal = [];
    $short = ['dieu-khoan-su-dung' => 'Điều khoản sử dụng', 'chinh-sach-bao-mat' => 'Chính sách bảo mật', 'chinh-sach-doi-hoan-ve' => 'Đổi, hủy và hoàn vé', 'chinh-sach-thanh-toan' => 'Thanh toán và giao vé', 'giai-quyet-khieu-nai' => 'Giải quyết khiếu nại', 'thong-tin-doanh-nghiep' => 'Thông tin doanh nghiệp'];
    foreach ($short as $slug => $title) $legal[] = [home_url('/' . $slug . '/'), $title];
    $moit = tvn_moit_url(); ?>
    <footer class="tvn-ft">
        <div class="tvn-ft-in">
            <div class="tvn-ft-brand">
                <a class="tvn-logo" href="<?php echo esc_url(home_url('/')); ?>"><?php echo tvn_logo(); ?></a>
                <p>Vé máy bay nội địa và quốc tế. Giữ chỗ trước, thanh toán trước hạn giữ chỗ, nhận vé qua email.</p>
                <dl class="tvn-ft-facts">
                    <dt>Doanh nghiệp</dt><dd><?php echo tvn_business_value('legal_name'); ?></dd>
                    <dt>Mã số thuế</dt><dd><?php echo tvn_business_value('tax_code'); ?></dd>
                    <dt>Địa chỉ</dt><dd><?php echo tvn_business_value('address'); ?></dd>
                </dl>
            </div>
            <nav class="tvn-ft-col" aria-label="Dịch vụ">
                <h2>Dịch vụ</h2>
                <?php foreach (tvn_nav_links(true) as [$u, $l]): ?><a href="<?php echo esc_url($u); ?>"><?php echo esc_html($l); ?></a><?php endforeach; ?>
            </nav>
            <nav class="tvn-ft-col" aria-label="Chính sách">
                <h2>Chính sách</h2>
                <?php foreach ($legal as [$u, $l]): ?><a href="<?php echo esc_url($u); ?>"><?php echo esc_html($l); ?></a><?php endforeach; ?>
            </nav>
            <div class="tvn-ft-col">
                <h2>Liên hệ</h2>
                <p><?php echo tvn_icon('phone', 16); ?> <?php echo tvn_business_value('phone'); ?></p>
                <p><?php echo tvn_icon('mail', 16); ?> <?php echo tvn_business_value('email'); ?></p>
                <p><?php echo tvn_icon('clock', 16); ?> <?php echo tvn_business_value('hours'); ?></p>
            </div>
        </div>
        <div class="tvn-ft-in tvn-ft-badges">
            <span class="tvn-ft-label">Thanh toán</span><span class="tvn-chip">VNPay</span><span class="tvn-chip">VietQR</span>
            <?php if ($moit): ?><a class="tvn-chip tvn-chip-moit" href="<?php echo esc_url($moit); ?>" rel="noopener"><?php echo tvn_icon('badge-check', 16); ?> Đã thông báo Bộ Công Thương</a><?php endif; ?>
        </div>
        <div class="tvn-ft-in tvn-ft-bottom">
            <span>© <?php echo esc_html(wp_date('Y')); ?> <?php echo esc_html($b['legal_name'] ?: 'TicketVietnam'); ?></span>
            <span><?php foreach (tvn_photo_credits() as $i => [$who, $lic, $url]): echo $i ? ' · ' : ''; ?><a href="<?php echo esc_url($url); ?>" rel="noopener"><?php echo esc_html($who); ?></a>, <?php echo esc_html($lic); endforeach; ?></span>
        </div>
    </footer>
<?php }, 5);

/* ---------- Nâng cấp: trang pháp lý ---------- */

add_action('init', function () {
    if (get_option('tvn_ui_version') === TVN_UI_VERSION) return;
    tvn_ui_upgrade();
    update_option('tvn_ui_version', TVN_UI_VERSION);
}, 20);

function tvn_ui_upgrade() {
    foreach (tvn_legal_pages() as $slug => [$title, $html]) {
        if (get_page_by_path($slug)) continue;
        wp_insert_post(['post_title' => $title, 'post_name' => $slug, 'post_content' => $html, 'post_status' => 'publish', 'post_type' => 'page']);
    }
    do_action('tvn_ui_upgrade');
}

/** Màu email WooCommerce theo bộ màu navy (chạy một lần; sau đó chủ site tự chỉnh trong WooCommerce → Cài đặt → Email). */
add_action('tvn_ui_upgrade', function () {
    if (get_option('tvn_email_branded')) return;
    update_option('woocommerce_email_base_color', '#234b7d');
    update_option('woocommerce_email_background_color', '#f8fafc');
    update_option('woocommerce_email_body_background_color', '#ffffff');
    update_option('woocommerce_email_text_color', '#0f172a');
    update_option('woocommerce_email_footer_text_color', '#64748b');
    update_option('woocommerce_email_footer_text', '{site_title} · Vé máy bay nội địa, giữ chỗ trước, thanh toán sau');
    update_option('tvn_email_branded', 1);
});
