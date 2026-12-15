<?php
/**
 * Cổng thanh toán VNPay (PAY 2.1.0) và payOS (VietQR), chép từ src/lib/payments/* của bản Next.js.
 *
 * Khóa cấu hình bằng hằng số trong wp-config.php (không lưu trong CSDL):
 *   TVN_VNPAY_TMN_CODE, TVN_VNPAY_HASH_SECRET, TVN_VNPAY_PAY_URL (mặc định sandbox)
 *   TVN_PAYOS_CLIENT_ID, TVN_PAYOS_API_KEY, TVN_PAYOS_CHECKSUM_KEY
 *
 * Nguồn xác nhận tiền duy nhất là IPN (VNPay) và webhook (payOS) có chữ ký; trang quay về chỉ hiển thị.
 * Ai được dùng cổng nào (như providersFor của bản Next):
 *   - Đơn dữ liệu mẫu: cổng thử; cổng thật chỉ cho quản trị viên khi "thanh toán thật" tắt (để thử sandbox).
 *   - Đơn Tripota thật: chỉ cổng thật, và chỉ khi bật "thanh toán thật" (hoặc quản trị viên đặt để thử).
 *     Cổng thử KHÔNG BAO GIỜ dùng cho đơn thật (sẽ xuất vé trừ tiền mà không thu tiền).
 */
if (!defined('ABSPATH')) exit;

const TVN_VNPAY_SANDBOX = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const TVN_PAYOS_API = 'https://api-merchant.payos.vn';

function tvn_const($name) { return defined($name) ? (string) constant($name) : ''; }

// ---------------- VNPay ----------------

function tvn_vnpay_cfg() {
    if (tvn_const('TVN_VNPAY_TMN_CODE') === '' || tvn_const('TVN_VNPAY_HASH_SECRET') === '') return null;
    return ['tmn' => tvn_const('TVN_VNPAY_TMN_CODE'), 'secret' => tvn_const('TVN_VNPAY_HASH_SECRET'), 'url' => tvn_const('TVN_VNPAY_PAY_URL') ?: TVN_VNPAY_SANDBOX];
}

/** Sắp theo tên, mã hóa URL (khoảng trắng thành +), nối key=value bằng &. */
function tvn_vnpay_sign_data($params) {
    $p = array_filter($params, fn($v, $k) => $k !== 'vnp_SecureHash' && $k !== 'vnp_SecureHashType' && $v !== '' && $v !== null, ARRAY_FILTER_USE_BOTH);
    ksort($p, SORT_STRING);
    $out = [];
    foreach ($p as $k => $v) $out[] = urlencode($k) . '=' . urlencode((string) $v);
    return implode('&', $out);
}

function tvn_vnpay_sign($params, $secret) { return hash_hmac('sha512', tvn_vnpay_sign_data($params), $secret); }

function tvn_vnpay_verify($params, $secret) {
    return hash_equals(tvn_vnpay_sign($params, $secret), strtolower((string) ($params['vnp_SecureHash'] ?? '')));
}

function tvn_vnpay_time($ts) { return wp_date('YmdHis', $ts, new DateTimeZone('Asia/Ho_Chi_Minh')); }

function tvn_ascii($s, $max) {
    $s = str_replace(['đ', 'Đ'], ['d', 'D'], remove_accents((string) $s));
    return substr(trim(preg_replace('/\s+/', ' ', preg_replace('/[^A-Za-z0-9 ]/', ' ', $s))), 0, $max);
}

function tvn_vnpay_url($cfg, $order, $txn_ref, $return_url) {
    $deadline = tvn_pay_deadline($order) ?: time() + 15 * MINUTE_IN_SECONDS;
    $ip = WC_Geolocation::get_ip_address() ?: '127.0.0.1';
    $params = [
        'vnp_Version' => '2.1.0', 'vnp_Command' => 'pay', 'vnp_TmnCode' => $cfg['tmn'],
        'vnp_Amount' => (string) ((int) round($order->get_total()) * 100), 'vnp_CurrCode' => 'VND',
        'vnp_TxnRef' => $txn_ref,
        'vnp_OrderInfo' => tvn_ascii('Thanh toan ve may bay ' . $order->get_meta('_tvn_pnr') . ' don ' . $order->get_id(), 255),
        'vnp_OrderType' => 'other', 'vnp_Locale' => 'vn', 'vnp_ReturnUrl' => $return_url,
        'vnp_IpAddr' => $ip, 'vnp_CreateDate' => tvn_vnpay_time(time()), 'vnp_ExpireDate' => tvn_vnpay_time($deadline),
    ];
    return $cfg['url'] . '?' . tvn_vnpay_sign_data($params) . '&vnp_SecureHash=' . tvn_vnpay_sign($params, $cfg['secret']);
}

function tvn_vnpay_succeeded($p) { return ($p['vnp_ResponseCode'] ?? '') === '00' && ($p['vnp_TransactionStatus'] ?? '00') === '00'; }

// ---------------- payOS ----------------

function tvn_payos_cfg() {
    foreach (['CLIENT_ID', 'API_KEY', 'CHECKSUM_KEY'] as $k) if (tvn_const('TVN_PAYOS_' . $k) === '') return null;
    return ['client' => tvn_const('TVN_PAYOS_CLIENT_ID'), 'api' => tvn_const('TVN_PAYOS_API_KEY'), 'checksum' => tvn_const('TVN_PAYOS_CHECKSUM_KEY')];
}

function tvn_payos_value($v) {
    if ($v === null || $v === 'null' || $v === 'undefined') return '';
    if (is_array($v)) {
        $sort = function ($x) use (&$sort) { if (is_array($x) && array_keys($x) !== range(0, count($x) - 1)) { ksort($x); } return is_array($x) ? array_map($sort, $x) : $x; };
        return wp_json_encode($sort($v), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    if (is_bool($v)) return $v ? 'true' : 'false';
    return (string) $v;
}

function tvn_payos_data_string($data) {
    ksort($data, SORT_STRING);
    $out = [];
    foreach ($data as $k => $v) $out[] = $k . '=' . tvn_payos_value($v);
    return implode('&', $out);
}

function tvn_payos_verify($data, $signature, $key) {
    return hash_equals(hash_hmac('sha256', tvn_payos_data_string($data), $key), strtolower((string) $signature));
}

/** Tạo link thanh toán. Trả ['checkoutUrl', 'paymentLinkId'] hoặc ném Exception. */
function tvn_payos_create($cfg, $order, $code, $return_url, $cancel_url) {
    $amount = (int) round($order->get_total());
    $desc = substr(preg_replace('/[^A-Za-z0-9 ]/', '', 'TVN' . $order->get_id()), 0, 9); // tối đa 9 ký tự
    $sig = hash_hmac('sha256', "amount=$amount&cancelUrl=$cancel_url&description=$desc&orderCode=$code&returnUrl=$return_url", $cfg['checksum']);
    $deadline = tvn_pay_deadline($order) ?: time() + 15 * MINUTE_IN_SECONDS;
    $res = wp_remote_post(TVN_PAYOS_API . '/v2/payment-requests', [
        'timeout' => 20,
        'headers' => ['Content-Type' => 'application/json', 'x-client-id' => $cfg['client'], 'x-api-key' => $cfg['api']],
        'body' => wp_json_encode([
            'orderCode' => $code, 'amount' => $amount, 'description' => $desc, 'returnUrl' => $return_url, 'cancelUrl' => $cancel_url,
            'expiredAt' => $deadline, 'buyerName' => tvn_ascii($order->get_billing_first_name(), 80),
            'buyerEmail' => $order->get_billing_email(), 'buyerPhone' => $order->get_billing_phone(), 'signature' => $sig,
        ]),
    ]);
    if (is_wp_error($res)) throw new Exception('payOS: ' . $res->get_error_message());
    $d = json_decode(wp_remote_retrieve_body($res), true);
    if (($d['code'] ?? '') !== '00' || empty($d['data']['checkoutUrl'])) throw new Exception('payOS: ' . ($d['desc'] ?? 'HTTP ' . wp_remote_retrieve_response_code($res)));
    return $d['data'];
}

// ---------------- Ghi nhận tiền (dùng chung) ----------------

/**
 * Ghi nhận tiền về cho đơn. Trả 'paid' | 'already' | 'amount_mismatch' | 'late' | 'not_found'.
 * Tiền về khi giữ chỗ đã hủy: không xuất vé, chuyển đơn sang chờ nhân viên hoàn tiền.
 */
function tvn_mark_paid($order, $amount, $txn, $source) {
    if (!$order || !$order->get_meta('_tvn_pnr')) return 'not_found';
    if ($order->get_meta('_tvn_paid_txn') || $order->has_status(['processing', 'completed'])) return 'already';
    if ((int) round($amount) !== (int) round($order->get_total())) {
        $order->add_order_note(sprintf('%s báo số tiền %s khác tổng đơn %s, chưa ghi nhận.', $source, tvn_money($amount), tvn_money($order->get_total())));
        return 'amount_mismatch';
    }
    $order->update_meta_data('_tvn_paid_txn', $source . ':' . $txn);
    $order->update_meta_data('_tvn_paid_at', time());
    $order->set_transaction_id((string) $txn);
    $order->set_payment_method_title($source);
    $order->save();
    if ($order->has_status(['cancelled', 'failed'])) {
        $order->update_status('on-hold', sprintf('%s: tiền về (%s, mã %s) sau khi giữ chỗ đã hủy. Không xuất vé; cần hoàn tiền cho khách.', $source, tvn_money($amount), $txn));
        $order->update_meta_data('_tvn_refund_due', 1);
        $order->save();
        tvn_alert(sprintf('Tiền về sau khi hủy giữ chỗ: đơn #%d, %s, cần hoàn tiền.', $order->get_id(), tvn_money($amount)));
        return 'late';
    }
    $order->payment_complete((string) $txn);
    return 'paid';
}

// ---------------- Cổng WooCommerce ----------------

add_action('plugins_loaded', function () {
    if (!class_exists('WC_Payment_Gateway')) return;

    abstract class TVN_Real_Gateway extends WC_Payment_Gateway {
        public function __construct() {
            $this->has_fields = false;
            $this->init_form_fields();
            $this->init_settings();
            $this->title = $this->get_option('title', $this->method_title);
            $this->description = $this->get_option('description', '');
            $this->enabled = $this->get_option('enabled', 'yes');
            add_action('woocommerce_update_options_payment_gateways_' . $this->id, [$this, 'process_admin_options']);
        }
        abstract protected function cfg();
        public function init_form_fields() {
            $this->form_fields = [
                'enabled' => ['title' => 'Bật', 'type' => 'checkbox', 'default' => 'yes'],
                'title' => ['title' => 'Tên hiển thị', 'type' => 'text', 'default' => $this->method_title],
                'description' => ['title' => 'Mô tả', 'type' => 'textarea', 'default' => ''],
            ];
        }
        public function is_available() { return parent::is_available() && $this->cfg() !== null; }
        public function admin_options() {
            echo '<p>' . ($this->cfg() ? 'Đã có khóa trong wp-config.php.' : '<strong>Chưa có khóa</strong> trong wp-config.php: cổng sẽ không hiện cho khách.') . '</p>';
            parent::admin_options();
        }
        protected function guard($order) {
            if (tvn_hold_expired($order)) { wc_add_notice('Đã quá hạn thanh toán của đặt chỗ này, vui lòng đặt lại.', 'error'); return false; }
            return true;
        }
    }

    class TVN_VNPay_Gateway extends TVN_Real_Gateway {
        public function __construct() {
            $this->id = 'tvn_vnpay';
            $this->method_title = 'Thẻ ATM, Visa/Master, QR (VNPay)';
            $this->method_description = 'VNPay PAY 2.1.0. IPN: ' . home_url('/?wc-api=tvn_vnpay_ipn');
            parent::__construct();
        }
        protected function cfg() { return tvn_vnpay_cfg(); }
        public function process_payment($order_id) {
            $order = wc_get_order($order_id);
            if (!$this->guard($order)) return ['result' => 'failure'];
            $ref = $order->get_id() . 'T' . time();
            $order->update_meta_data('_tvn_vnpay_ref', $ref);
            $order->save();
            return ['result' => 'success', 'redirect' => tvn_vnpay_url($this->cfg(), $order, $ref, home_url('/?wc-api=tvn_vnpay_return'))];
        }
    }

    class TVN_PayOS_Gateway extends TVN_Real_Gateway {
        public function __construct() {
            $this->id = 'tvn_payos';
            $this->method_title = 'Chuyển khoản qua mã VietQR (payOS)';
            $this->method_description = 'payOS. Webhook: ' . home_url('/?wc-api=tvn_payos_webhook');
            parent::__construct();
        }
        protected function cfg() { return tvn_payos_cfg(); }
        public function process_payment($order_id) {
            $order = wc_get_order($order_id);
            if (!$this->guard($order)) return ['result' => 'failure'];
            $n = (int) $order->get_meta('_tvn_payos_n') + 1; // payOS không nhận lại orderCode đã dùng
            $code = $order->get_id() * 100 + $n;
            $order->update_meta_data('_tvn_payos_n', $n);
            $order->save();
            try {
                $d = tvn_payos_create($this->cfg(), $order, $code, home_url('/?wc-api=tvn_payos_return&o=' . $order->get_id() . '&k=' . $order->get_order_key()), $order->get_checkout_payment_url());
            } catch (Exception $e) {
                $order->add_order_note('Tạo link payOS lỗi: ' . $e->getMessage());
                wc_add_notice('Không tạo được mã thanh toán, vui lòng thử lại hoặc chọn cách khác.', 'error');
                return ['result' => 'failure'];
            }
            return ['result' => 'success', 'redirect' => $d['checkoutUrl']];
        }
    }

    add_filter('woocommerce_payment_gateways', function ($g) { $g[] = 'TVN_VNPay_Gateway'; $g[] = 'TVN_PayOS_Gateway'; return $g; });
}, 11);

/** Đơn đang thanh toán trên trang order-pay (nếu có). */
function tvn_current_pay_order() {
    global $wp;
    $id = isset($wp->query_vars['order-pay']) ? absint($wp->query_vars['order-pay']) : 0;
    return $id ? wc_get_order($id) : null;
}

add_filter('woocommerce_available_payment_gateways', function ($gws) {
    if (is_admin() && !wp_doing_ajax()) return $gws;
    $order = tvn_current_pay_order();
    if (!$order || !$order->get_meta('_tvn_pnr')) return $gws;
    $live_pay = get_option('tvn_payment_live') === 'yes';
    $staff = current_user_can('manage_woocommerce');
    $live_order = $order->get_meta('_tvn_mode') === 'live';
    foreach ($gws as $id => $g) {
        $real = in_array($id, ['tvn_vnpay', 'tvn_payos'], true);
        if ($id === 'tvn_test') { if ($live_order) unset($gws[$id]); continue; }
        if (!$real) { unset($gws[$id]); continue; } // đơn vé chỉ dùng cổng của plugin
        if ($live_order ? !($live_pay || $staff) : !($staff && !$live_pay)) unset($gws[$id]);
    }
    return $gws;
});

// ---------------- IPN, webhook, trang quay về ----------------

add_action('woocommerce_api_tvn_vnpay_ipn', function () {
    $reply = function ($code, $msg) { wp_send_json(['RspCode' => $code, 'Message' => $msg]); };
    $cfg = tvn_vnpay_cfg();
    $p = array_map('wp_unslash', array_filter($_GET, fn($k) => str_starts_with($k, 'vnp_'), ARRAY_FILTER_USE_KEY));
    if (!$cfg || !tvn_vnpay_verify($p, $cfg['secret'])) $reply('97', 'Invalid signature');
    $order = wc_get_order((int) strtok((string) ($p['vnp_TxnRef'] ?? ''), 'T'));
    if (!$order || $order->get_meta('_tvn_vnpay_ref') === '') $reply('01', 'Order not found');
    if (!tvn_vnpay_succeeded($p)) {
        $order->add_order_note('VNPay báo giao dịch không thành công (mã ' . sanitize_text_field($p['vnp_ResponseCode'] ?? '') . ').');
        $reply('00', 'Confirm Success');
    }
    $r = tvn_mark_paid($order, ((int) $p['vnp_Amount']) / 100, sanitize_text_field($p['vnp_TransactionNo'] ?? ''), 'VNPay');
    if ($r === 'amount_mismatch') $reply('04', 'invalid amount');
    if ($r === 'already') $reply('02', 'Order already confirmed');
    $reply('00', 'Confirm Success');
});

add_action('woocommerce_api_tvn_vnpay_return', function () {
    $cfg = tvn_vnpay_cfg();
    $p = array_map('wp_unslash', array_filter($_GET, fn($k) => str_starts_with($k, 'vnp_'), ARRAY_FILTER_USE_KEY));
    $order = wc_get_order((int) strtok((string) ($p['vnp_TxnRef'] ?? ''), 'T'));
    if (!$cfg || !$order || !tvn_vnpay_verify($p, $cfg['secret'])) wp_die('Liên kết thanh toán không hợp lệ.');
    // Chỉ hiển thị; tiền được ghi nhận qua IPN.
    if (!tvn_vnpay_succeeded($p)) {
        wc_add_notice('Thanh toán chưa thành công. Bạn có thể thử lại trước hạn giữ chỗ.', 'error');
        wp_safe_redirect($order->get_checkout_payment_url());
    } else {
        wp_safe_redirect($order->get_checkout_order_received_url());
    }
    exit;
});

add_action('woocommerce_api_tvn_payos_webhook', function () {
    $cfg = tvn_payos_cfg();
    $body = json_decode(file_get_contents('php://input'), true);
    if (!$cfg || empty($body['data']) || empty($body['signature']) || !tvn_payos_verify($body['data'], $body['signature'], $cfg['checksum'])) {
        wp_send_json(['error' => 'invalid signature'], 400);
    }
    $d = $body['data'];
    if (($body['code'] ?? '') === '00' && ($d['code'] ?? '') === '00') {
        $order = wc_get_order(intdiv((int) $d['orderCode'], 100));
        $r = tvn_mark_paid($order, (int) $d['amount'], (string) ($d['reference'] ?? $d['paymentLinkId'] ?? ''), 'payOS');
        if ($r !== 'paid' && $r !== 'already' && function_exists('wc_get_logger')) wc_get_logger()->warning("payOS orderCode {$d['orderCode']}: $r", ['source' => 'tvn-payment']);
    }
    wp_send_json(['success' => true]); // luôn 2xx khi chữ ký đúng (payOS gửi thử khi xác nhận URL)
});

add_action('woocommerce_api_tvn_payos_return', function () {
    $order = wc_get_order(absint($_GET['o'] ?? 0));
    // Cần khóa đơn: không cho đoán số đơn để mở trang nhận đơn của người khác.
    if (!$order || !hash_equals($order->get_order_key(), (string) wp_unslash($_GET['k'] ?? ''))) wp_die('Liên kết thanh toán không hợp lệ.', '', ['response' => 404]);
    // Chỉ hiển thị; tiền được ghi nhận qua webhook. Webhook có thể đến sau vài giây.
    wp_safe_redirect($order->get_checkout_order_received_url());
    exit;
});
