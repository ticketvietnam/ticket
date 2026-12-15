<?php
/**
 * Cổng thanh toán thử: bấm là "đã trả". Bản thật thay bằng plugin VNPay/payOS cho WooCommerce
 * (bên thứ ba) hoặc tự viết IPN như bản Next.js.
 */
if (!defined('ABSPATH')) exit;

class TVN_Test_Gateway extends WC_Payment_Gateway {
    public function __construct() {
        $this->id = 'tvn_test';
        $this->method_title = 'Cổng thanh toán thử (TVN)';
        $this->method_description = 'Giả lập thanh toán thành công, chỉ dùng để thử luồng vé.';
        $this->has_fields = false;
        $this->init_form_fields();
        $this->init_settings();
        $this->title = $this->get_option('title', 'Thanh toán thử');
        $this->description = $this->get_option('description', 'Không trừ tiền thật. Bấm Đặt hàng là coi như đã thanh toán.');
        $this->enabled = $this->get_option('enabled', 'yes');
        add_action('woocommerce_update_options_payment_gateways_' . $this->id, [$this, 'process_admin_options']);
    }

    public function init_form_fields() {
        $this->form_fields = [
            'enabled' => ['title' => 'Bật', 'type' => 'checkbox', 'default' => 'yes'],
            'title' => ['title' => 'Tên hiển thị', 'type' => 'text', 'default' => 'Thanh toán thử'],
            'description' => ['title' => 'Mô tả', 'type' => 'textarea', 'default' => 'Không trừ tiền thật. Bấm Đặt hàng là coi như đã thanh toán.'],
        ];
    }

    public function process_payment($order_id) {
        $order = wc_get_order($order_id);
        if ($order->get_meta('_tvn_mode') === 'live') { // không bao giờ "trả thử" cho đơn thật
            wc_add_notice('Cổng thử không dùng cho đặt chỗ thật.', 'error');
            return ['result' => 'failure'];
        }
        if ($order->get_meta('_tvn_pnr') && tvn_hold_expired($order)) {
            wc_add_notice('Đã hết hạn giữ chỗ, vui lòng đặt lại.', 'error');
            return ['result' => 'failure'];
        }
        $order->payment_complete('THU-' . strtoupper(wp_generate_password(8, false)));
        return ['result' => 'success', 'redirect' => $this->get_return_url($order)];
    }
}
