<?php
if (!defined('ABSPATH')) exit;
/**
 * Lớp bảo vệ chung: header bảo mật, chặn dò tên đăng nhập, tắt XML-RPC,
 * giới hạn đăng nhập sai, giới hạn tần suất tìm chuyến và tra cứu theo IP.
 * Kiểm tra sẵn sàng chạy thật: tvn_preflight() (trang Vé máy bay và lệnh wp tvn preflight).
 */

// ---------------- Header bảo mật ----------------

function tvn_security_headers() {
    if (headers_sent()) return;
    header_remove('X-Powered-By');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()');
    if (is_ssl()) header('Strict-Transport-Security: max-age=31536000');
}
add_action('send_headers', 'tvn_security_headers');
add_action('login_init', 'tvn_security_headers');
add_action('admin_init', 'tvn_security_headers');

// ---------------- Chặn dò tên đăng nhập ----------------

add_action('template_redirect', function () {
    if (is_user_logged_in()) return;
    if (isset($_GET['author']) || is_author()) { wp_safe_redirect(home_url('/'), 301); exit; }
}, 1);
add_filter('rest_endpoints', function ($e) {
    if (is_user_logged_in()) return $e;
    foreach (array_keys($e) as $route) if (str_starts_with($route, '/wp/v2/users')) unset($e[$route]);
    return $e;
});
add_filter('wp_sitemaps_add_provider', fn($p, $name) => $name === 'users' ? false : $p, 10, 2);
add_filter('oembed_response_data', function ($d) { unset($d['author_name'], $d['author_url']); return $d; });

// ---------------- XML-RPC, lộ phiên bản ----------------

add_filter('xmlrpc_enabled', '__return_false');
add_filter('xmlrpc_methods', fn() => []);
add_filter('wp_headers', function ($h) { unset($h['X-Pingback']); return $h; });
remove_action('wp_head', 'wp_generator');
remove_action('wp_head', 'rsd_link');
add_filter('the_generator', '__return_empty_string');

// ---------------- Giới hạn tần suất theo IP ----------------

function tvn_client_ip() {
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : '0.0.0.0';
}

/** Đếm theo cửa sổ cố định. Trả true nếu còn trong hạn mức (và đã cộng lần này khi $hit). */
function tvn_rate_ok($bucket, $max, $window, $hit = true) {
    $key = 'tvn_rl_' . $bucket . '_' . md5(tvn_client_ip());
    $n = (int) get_transient($key);
    if ($n >= $max) return false;
    if ($hit) set_transient($key, $n + 1, $window);
    return true;
}

function tvn_rate_count($bucket) { return (int) get_transient('tvn_rl_' . $bucket . '_' . md5(tvn_client_ip())); }

// ---------------- Đăng nhập sai ----------------

define('TVN_LOGIN_MAX_FAILS', 5);
define('TVN_LOGIN_LOCK', 15 * MINUTE_IN_SECONDS);

add_action('wp_login_failed', function () { tvn_rate_ok('login', PHP_INT_MAX, TVN_LOGIN_LOCK); });
add_filter('authenticate', function ($user, $username) {
    if ($username === '' || $username === null) return $user;
    if (tvn_rate_count('login') >= TVN_LOGIN_MAX_FAILS) {
        return new WP_Error('tvn_locked', 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.');
    }
    return $user;
}, 99, 2);
add_filter('login_errors', function ($m) {
    return str_contains((string) $m, 'thử lại sau 15 phút') ? $m : '<strong>Lỗi:</strong> Tên đăng nhập hoặc mật khẩu không đúng.';
});

// ---------------- Kiểm tra sẵn sàng chạy thật ----------------

/** Danh sách mục kiểm tra: [nhóm, tên, ok|warn|fail, ghi chú]. $network: thử kết nối Tripota. */
function tvn_preflight($network = false) {
    $r = [];
    $add = function ($g, $n, $s, $note = '') use (&$r) { $r[] = [$g, $n, $s, $note]; };

    // Tripota
    $missing = array_values(array_filter(['BASE_URL', 'PARTNER_CODE', 'USERNAME', 'PASSWORD'], fn($k) => tvn_tp_cfg($k) === ''));
    $add('Tripota', 'Đủ hằng cấu hình', $missing ? 'fail' : 'ok', $missing ? 'Thiếu TVN_TRIPOTA_' . implode(', TVN_TRIPOTA_', $missing) : 'Hệ tìm: ' . implode(', ', tvn_tp_systems()));
    $base = tvn_tp_cfg('BASE_URL');
    $add('Tripota', 'Địa chỉ dùng HTTPS', str_starts_with($base, 'https://') ? 'ok' : 'fail', $base ? (string) wp_parse_url($base, PHP_URL_HOST) : '');
    $add('Tripota', 'Chế độ', tvn_tp_mode() === 'live' ? 'ok' : 'warn', tvn_tp_mode() === 'live' ? 'Đang chạy thật' : 'Đang dùng dữ liệu mẫu (TVN_TRIPOTA_MODE=mock). Xóa dòng này khi đăng nhập thử thành công.');
    if ($network && !$missing) {
        $host = (string) wp_parse_url($base, PHP_URL_HOST);
        $t = microtime(true);
        $res = wp_remote_get('https://' . $host . '/', ['timeout' => 12, 'redirection' => 0]);
        $ms = (int) ((microtime(true) - $t) * 1000);
        if (is_wp_error($res)) {
            $msg = $res->get_error_message();
            $reset = stripos($msg, 'reset') !== false || stripos($msg, 'cURL error 35') !== false;
            $add('Tripota', 'Kết nối mạng tới ' . $host, 'fail', $reset ? 'Bị ngắt ngay khi bắt tay TLS: IP máy chủ chưa được Tripota whitelist.' : $msg);
        } else {
            $add('Tripota', 'Kết nối mạng tới ' . $host, 'ok', "HTTP " . wp_remote_retrieve_response_code($res) . ", {$ms} ms");
            try {
                tvn_tp_token(true);
                $add('Tripota', 'Đăng nhập lấy token', 'ok', 'Không tìm, không đặt chỗ.');
            } catch (TVN_Tripota_Error $e) {
                $add('Tripota', 'Đăng nhập lấy token', 'fail', $e->getMessage());
            }
        }
    }

    // Tiền
    $issue = get_option('tvn_issue_enabled') === 'yes';
    $add('Xuất vé', 'Tự xuất vé sau thanh toán', $issue ? 'warn' : 'ok', $issue ? 'Đang BẬT: đơn đã thanh toán sẽ tự xuất trong hạn mức.' : 'Tắt: nhân viên duyệt từng đơn (an toàn khi mới chạy thật).');
    $lim = (int) get_option('tvn_issue_daily_limit', 5);
    $max = (int) get_option('tvn_issue_max_amount', 10000000);
    $add('Xuất vé', 'Hạn mức tự xuất', ($lim > 0 && $max > 0) ? 'ok' : 'warn', ($lim ?: 'không giới hạn') . ' đơn/ngày, tối đa ' . ($max ? tvn_money($max) : 'không giới hạn') . '/đơn');
    $pay = get_option('tvn_payment_live') === 'yes';
    $gw = (tvn_vnpay_cfg() ? 1 : 0) + (tvn_payos_cfg() ? 1 : 0);
    $add('Thanh toán', 'Khóa cổng VNPay / payOS', $gw ? 'ok' : 'fail', 'VNPay ' . (tvn_vnpay_cfg() ? 'có' : 'chưa có') . ', payOS ' . (tvn_payos_cfg() ? 'có' : 'chưa có'));
    $add('Thanh toán', 'Thanh toán thật cho khách', $pay ? ($gw ? 'ok' : 'fail') : 'warn', $pay ? 'Đang bật' : 'Đang tắt: khách chưa trả tiền thật được.');
    if ($c = tvn_vnpay_cfg()) $add('Thanh toán', 'VNPay dùng máy chủ thật', str_contains((string) $c['url'], 'sandbox') ? 'warn' : 'ok', (string) wp_parse_url($c['url'], PHP_URL_HOST));

    // Vận hành
    $tg = tvn_const('TVN_TELEGRAM_BOT_TOKEN') && tvn_const('TVN_TELEGRAM_CHAT_ID');
    $add('Vận hành', 'Cảnh báo Telegram', $tg ? 'ok' : 'warn', $tg ? '' : 'Chưa có TVN_TELEGRAM_*: lỗi xuất vé chỉ nằm trong nhật ký.');
    $as = function_exists('as_next_scheduled_action') ? as_next_scheduled_action('tvn_recheck_issues') : false;
    $add('Vận hành', 'Lịch đối soát 15 phút', $as ? 'ok' : 'warn', $as ? 'Lần tới ' . wp_date('H:i d/m', (int) $as) : 'Chưa thấy lịch tvn_recheck_issues');
    $add('Vận hành', 'Cron thật (không dựa vào lượt truy cập)', defined('DISABLE_WP_CRON') && DISABLE_WP_CRON ? 'ok' : 'warn', defined('DISABLE_WP_CRON') && DISABLE_WP_CRON ? 'DISABLE_WP_CRON + cron hệ thống' : 'WP-Cron chạy theo lượt truy cập');

    // Bảo mật
    $add('Bảo mật', 'HTTPS', str_starts_with(home_url(), 'https://') ? 'ok' : 'fail', home_url());
    $add('Bảo mật', 'Khóa sửa mã trong wp-admin', defined('DISALLOW_FILE_EDIT') && DISALLOW_FILE_EDIT ? 'ok' : 'warn', 'DISALLOW_FILE_EDIT');
    $add('Bảo mật', 'Không hiện lỗi PHP cho khách', (defined('WP_DEBUG_DISPLAY') && !WP_DEBUG_DISPLAY) || !(defined('WP_DEBUG') && WP_DEBUG) ? 'ok' : 'fail', '');
    $admins = get_users(['role' => 'administrator', 'fields' => ['user_login']]);
    $weak = array_filter($admins, fn($u) => in_array(strtolower($u->user_login), ['admin', 'administrator', 'root'], true));
    $add('Bảo mật', 'Tên quản trị khó đoán', $weak ? 'warn' : 'ok', count($admins) . ' quản trị viên' . ($weak ? '; có tài khoản tên "admin": nên đổi tên hoặc hạ quyền' : ''));
    $add('Bảo mật', 'Chặn công cụ tìm kiếm', get_option('blog_public') ? 'warn' : 'ok', get_option('blog_public') ? 'Đang cho index' : 'noindex (bật khi chuyển tên miền chính)');
    return $r;
}

function tvn_preflight_table($rows) {
    $icon = ['ok' => '✅', 'warn' => '⚠️', 'fail' => '❌'];
    echo '<table class="widefat striped" style="max-width:960px"><thead><tr><th>Nhóm</th><th>Mục</th><th>Kết quả</th><th>Ghi chú</th></tr></thead><tbody>';
    foreach ($rows as [$g, $n, $s, $note]) printf('<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>', esc_html($g), esc_html($n), $icon[$s], esc_html($note));
    echo '</tbody></table>';
}

add_action('admin_post_tvn_preflight', function () {
    if (!current_user_can('tvn_system') || !wp_verify_nonce($_GET['_wpnonce'] ?? '', 'tvn_preflight')) wp_die('Không có quyền.');
    set_transient('tvn_preflight_' . get_current_user_id(), tvn_preflight(true), 10 * MINUTE_IN_SECONDS);
    wp_safe_redirect(admin_url('admin.php?page=tvn-flights#tvn-preflight'));
    exit;
});

if (defined('WP_CLI') && WP_CLI) {
    WP_CLI::add_command('tvn preflight', function ($args, $assoc) {
        $rows = tvn_preflight(!empty($assoc['network']));
        $n = ['ok' => 0, 'warn' => 0, 'fail' => 0];
        foreach ($rows as [$g, $name, $s, $note]) { $n[$s]++; WP_CLI::line(strtoupper(str_pad($s, 4)) . " [$g] $name" . ($note !== '' ? " - $note" : '')); }
        WP_CLI::line("TONG ok={$n['ok']} warn={$n['warn']} fail={$n['fail']}");
    });
}
