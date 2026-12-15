<?php
if (!defined('ABSPATH')) exit; // chỉ chạy bằng: wp eval-file wp-content/plugins/tvn-flights/tests/tvn-test.php
// Kiểm thử luồng lõi trên dữ liệu mẫu. Chạy: wp eval-file /root/tvn-test.php
$ok = 0; $fail = 0; $ids = [];
$t = function ($name, $cond, $extra = '') use (&$ok, &$fail) { if ($cond) $ok++; else $fail++; echo ($cond ? 'PASS ' : 'FAIL ') . $name . ($extra !== '' ? " [$extra]" : '') . "\n"; };
$di = wp_date('Y-m-d', time() + 12 * DAY_IN_SECONDS);
$q = ['tu' => 'HAN', 'den' => 'SGN', 'di' => $di, 've' => '', 'nl' => 2, 'te' => 0, 'eb' => 1];
$old_rules = get_option('tvn_fee_rules', null);
delete_option('tvn_fee_rules'); update_option('tvn_service_fee', 0);
$r = tvn_search_flights($q);
$t('tim chuyen mau', count($r['offers']) > 0 && $r['mode'] === 'mock', count($r['offers']) . ' lua chon');
$o = $r['offers'][0];
$t('chua co phi: total = net', $o['service_fee'] === 0 && $o['total'] === $o['net']);
$t('offer cong khai khong co secret', !isset($o['secret']));
update_option('tvn_fee_rules', [
  ['id' => 'a', 'name' => 'Chung', 'active' => true, 'airline' => '', 'scope' => 'ALL', 'adt' => 50000, 'chd' => 50000, 'inf' => 0, 'from' => '', 'to' => '', 'priority' => 0],
  ['id' => 'b', 'name' => 'Noi dia', 'active' => true, 'airline' => '', 'scope' => 'DOMESTIC', 'adt' => 30000, 'chd' => 30000, 'inf' => 10000, 'from' => '', 'to' => '', 'priority' => 0],
]);
$r2 = tvn_search_flights($q);
$o2 = $r2['offers'][0];
$t('phi theo chinh sach noi dia (2x30k + 1x10k)', $o2['service_fee'] === 70000 && $o2['fee_rule'] === 'Noi dia', $o2['service_fee'] . ' ' . $o2['fee_rule']);
$full = tvn_get_offer($o2['id']);
$t('offer day du trong transient', $full && $full['total'] === $o2['total']);
$chk = tvn_tp_check($full);
$t('kiem gia (mau) giu nguyen', $chk['net'] === $full['net'] && $chk['domestic'] === true);
$pax = [
  ['type' => 'adt', 'ho' => 'NGUYEN', 'ten' => 'VAN AN', 'ns' => '1990-01-01', 'gt' => 'M', 'name' => 'NGUYEN VAN AN'],
  ['type' => 'adt', 'ho' => 'TRAN', 'ten' => 'THI BINH', 'ns' => '1992-02-02', 'gt' => 'F', 'name' => 'TRAN THI BINH'],
  ['type' => 'inf', 'ho' => 'NGUYEN', 'ten' => 'BE', 'ns' => wp_date('Y-m-d', time() - 200 * DAY_IN_SECONDS), 'gt' => 'M', 'name' => 'NGUYEN BE'],
];
$em = 'kiemthu' . wp_rand(1000, 9999) . '@example.com';
$c = ['name' => 'Kiem Thu', 'email' => $em, 'phone' => '+84900' . wp_rand(100000, 999999)];
$a = tvn_create_hold_order($full, $c, $pax);
$t('giu cho tao don', $a instanceof WC_Order, is_wp_error($a) ? $a->get_error_message() : '');
if ($a instanceof WC_Order) {
  $ids[] = $a->get_id();
  $t('don: pending, mode mock, PNR, tong = net + phi', $a->has_status('pending') && $a->get_meta('_tvn_mode') === 'mock' && strlen($a->get_meta('_tvn_pnr')) === 6 && (int) $a->get_total() === $o2['total'], $a->get_total());
  $t('lich huy giu cho', (bool) as_next_scheduled_action('tvn_expire_hold', ['order_id' => $a->get_id()], 'tvn'));
  $t('can thanh toan', $a->needs_payment());
}
$b = tvn_create_hold_order($full, $c, $pax); if ($b instanceof WC_Order) $ids[] = $b->get_id();
$x = tvn_create_hold_order($full, $c, $pax); if ($x instanceof WC_Order) $ids[] = $x->get_id();
$t('han muc: don giu thu 3 bi chan', is_wp_error($x), is_wp_error($x) ? $x->get_error_message() : 'khong bi chan');
// thanh toán + xuất vé mẫu
$a->payment_complete('TEST');
$a = wc_get_order($a->get_id());
$t('thanh toan -> processing', $a->has_status('processing'));
tvn_issue_ticket($a->get_id());
$a = wc_get_order($a->get_id());
$tk = $a->get_meta('_tvn_tickets');
$t('xuat ve mau -> completed, 2 so ve (em be di kem)', $a->has_status('completed') && count($tk) === 2, count((array) $tk) . ' ve');
$t('khoa xuat ve da nha', get_option('tvn_issue_claim_' . $a->get_id()) === false);
// hủy giữ chỗ
$b = wc_get_order($b->get_id());
$t('huy giu cho', tvn_cancel_hold($b, 'Kiem thu huy') && wc_get_order($b->get_id())->has_status('cancelled'));
// xuất vé lỗi
$c2 = ['name' => 'Kiem Thu', 'email' => 'xuatve-loi-' . wp_rand(1000, 9999) . '@example.com', 'phone' => '+84911' . wp_rand(100000, 999999)];
$e = tvn_create_hold_order($full, $c2, $pax);
if ($e instanceof WC_Order) {
  $ids[] = $e->get_id();
  $e->payment_complete('TEST2'); tvn_issue_ticket($e->get_id()); $e = wc_get_order($e->get_id());
  $t('xuat ve loi -> on-hold, state failed', $e->has_status('on-hold') && $e->get_meta('_tvn_issue_state') === 'failed');
}
// giữ chỗ lỗi
$g = tvn_create_hold_order($full, ['name' => 'K', 'email' => 'giucho-loi-' . wp_rand(1000, 9999) . '@example.com', 'phone' => '+84922' . wp_rand(100000, 999999)], $pax);
$t('giu cho loi -> WP_Error', is_wp_error($g), is_wp_error($g) ? $g->get_error_message() : '');
// cổng xuất vé cho đơn thật (không gọi Tripota)
$fake = new WC_Order(); $fake->update_meta_data('_tvn_mode', 'live'); $fake->update_meta_data('_tvn_net', 20000000);
update_option('tvn_issue_enabled', 'no');
$t('cong: tat cong tac -> chan', (bool) tvn_issue_gate($fake), (string) tvn_issue_gate($fake));
update_option('tvn_issue_enabled', 'yes');
$t('cong: vuot gia tri toi da -> chan', str_contains((string) tvn_issue_gate($fake), 'tối đa'));
$fake->update_meta_data('_tvn_issue_approved', 'admin');
$t('cong: nhan vien duyet -> qua', tvn_issue_gate($fake) === null);
update_option('tvn_issue_enabled', 'no');
// lịch chạy nền
$t('lich doi soat 15 phut', (bool) as_next_scheduled_action('tvn_recheck_issues', [], 'tvn'));
// ---- 0.4.0: thanh toán, nhắc bay, mặt vé, yêu cầu, số liệu, hóa đơn, vai trò ----
$c3 = ['name' => 'Kiem Thu', 'email' => 'kt3-' . wp_rand(1000, 9999) . '@example.com', 'phone' => '+84933' . wp_rand(100000, 999999)];
$p1 = tvn_create_hold_order($full, $c3, $pax);
if ($p1 instanceof WC_Order) {
  $ids[] = $p1->get_id();
  $t('tien thieu -> amount_mismatch', tvn_mark_paid($p1, $p1->get_total() - 1000, 'X1', 'VNPay') === 'amount_mismatch');
  $t('tien du -> paid', tvn_mark_paid($p1, $p1->get_total(), 'X2', 'VNPay') === 'paid' && wc_get_order($p1->get_id())->has_status('processing'));
  $t('goi lai -> already', tvn_mark_paid(wc_get_order($p1->get_id()), $p1->get_total(), 'X2', 'VNPay') === 'already');
}
$p2 = tvn_create_hold_order($full, ['name' => 'K', 'email' => 'kt4-' . wp_rand(1000, 9999) . '@example.com', 'phone' => '+84944' . wp_rand(100000, 999999)], $pax);
if ($p2 instanceof WC_Order) {
  $ids[] = $p2->get_id();
  tvn_cancel_hold($p2, 'Kiem thu');
  $p2 = wc_get_order($p2->get_id());
  $t('tien ve sau huy -> late, on-hold, can hoan', tvn_mark_paid($p2, $p2->get_total(), 'X3', 'payOS') === 'late' && wc_get_order($p2->get_id())->has_status('on-hold') && wc_get_order($p2->get_id())->get_meta('_tvn_refund_due'));
  $t('bat thuong co don can hoan', (bool) array_filter(tvn_anomalies(), fn($r) => $r[0]->get_id() === $p2->get_id()));
}
$t('chu ky VNPay khop', tvn_vnpay_verify(['vnp_A' => '1', 'vnp_SecureHash' => tvn_vnpay_sign(['vnp_A' => '1'], 'k')], 'k') && !tvn_vnpay_verify(['vnp_A' => '2', 'vnp_SecureHash' => tvn_vnpay_sign(['vnp_A' => '1'], 'k')], 'k'));
$t('chu ky payOS khop', tvn_payos_verify(['b' => 2, 'a' => 'x'], hash_hmac('sha256', 'a=x&b=2', 'k'), 'k'));
// nhắc bay: sửa giờ bay của đơn đã xuất thành 10 giờ nữa
$a2 = wc_get_order($a->get_id());
if ($a2) {
  $off = $a2->get_meta('_tvn_offer'); $off['legs'][0]['start'] = wp_date('Y-m-d\TH:i:s', time() + 10 * HOUR_IN_SECONDS, new DateTimeZone('Asia/Ho_Chi_Minh'));
  $a2->update_meta_data('_tvn_offer', $off); $a2->save();
  $n1 = tvn_remind_departures(); $n2 = tvn_remind_departures();
  $t('nhac bay gui 1 lan', $n1 >= 1 && $n2 === 0, "$n1 roi $n2");
  $t('mat ve co PNR', str_contains(tvn_eticket_html($a2), $a2->get_meta('_tvn_pnr')));
  $t('link check-in VJ', tvn_checkin_url('VJ') !== null);
  tvn_add_request($a2, 'hoan', 'kiem thu');
  $a2 = wc_get_order($a2->get_id());
  $t('yeu cau doi/hoan luu', count($a2->get_meta('_tvn_requests')) === 1 && $a2->get_meta('_tvn_request_open'));
}
[$iv, $ie] = tvn_validate_invoice(['hd' => 1, 'mst' => '0101234567', 'cty' => 'Cong ty ABC', 'dc' => '1 Ly Thuong Kiet, Ha Noi']);
[$iv2, $ie2] = tvn_validate_invoice(['hd' => 1, 'mst' => '123', 'cty' => '', 'dc' => '']);
$t('hoa don: hop le / sai MST', $iv && !$ie && count($ie2) === 3);
$st = get_option('tvn_stats', [])[wp_date('Y-m-d')] ?? [];
$t('so lieu dem tim/giu/xuat', ($st['search'] ?? 0) > 0 && ($st['hold'] ?? 0) > 0 && ($st['issued'] ?? 0) > 0, wp_json_encode($st));
tvn_install_roles();
$t('vai tro Ke toan, CSKH', get_role('tvn_accountant') && get_role('tvn_support') && get_role('administrator')->has_cap('tvn_system'));
// giao diện 0.5.x
$t('40 trang chang, slug giong ban Next', count(tvn_routes()) === 40 && tvn_route_slug('HAN', 'SGN') === 'ha-noi-di-tp-ho-chi-minh' && tvn_route_slug('SGN', 'VDO') === 'tp-ho-chi-minh-di-quang-ninh');
$rp = tvn_route_page(['HAN', 'DAD', 'ha-noi-di-da-nang']);
$t('trang chang co FAQ JSON-LD va o tim', str_contains($rp, 'FAQPage') && str_contains($rp, 'data-tvn-search') && str_contains($rp, 'Đà Nẵng'));
$home = do_shortcode('[tvn_home]');
$t('trang chu 7 khoi, khong nhan ky thuat', str_contains($home, 'FAQPage') && str_contains($home, 'tvn-map-tpl') && !preg_match('/autoIssue|GDS|Tripota|ISO/i', $home));
$res = tvn_render_results(tvn_mock_search('HAN', 'SGN', wp_date('Y-m-d', time() + 9 * DAY_IN_SECONDS), null, 1, 0, 0), 'mock', ['tu' => 'HAN', 'den' => 'SGN', 'di' => wp_date('Y-m-d', time() + 9 * DAY_IN_SECONDS), 've' => '', 'nl' => 1, 'te' => 0, 'eb' => 0]);
$t('ket qua co dai ngay, loc, the chuyen', substr_count($res, 'class="tvn-day') >= 4 && str_contains($res, 'data-tvn-results') && str_contains($res, 'tvn-fc"'));
// bảo mật 0.5.6
$_SERVER['REMOTE_ADDR'] = '192.0.2.77';
delete_transient('tvn_rl_tkt_' . md5('192.0.2.77'));
$rl = [tvn_rate_ok('tkt', 2, 60), tvn_rate_ok('tkt', 2, 60), tvn_rate_ok('tkt', 2, 60)];
delete_transient('tvn_rl_tkt_' . md5('192.0.2.77'));
$t('gioi han tan suat theo IP', $rl === [true, true, false]);
$t('an thong bao ky thuat voi khach', !str_contains(tvn_tp_public_message(new TVN_Tripota_Error('Tripota trả HTTP 503', null, 503)), 'Tripota') && tvn_tp_public_message(new TVN_Tripota_Error('Hết chỗ', null, 400)) === 'Hết chỗ');
$pf = tvn_preflight(false);
$names = array_column($pf, 1);
$t('kiem tra san sang co du nhom', in_array('Đủ hằng cấu hình', $names, true) && in_array('Tự xuất vé sau thanh toán', $names, true) && in_array('Khóa sửa mã trong wp-admin', $names, true));
$t('tat XML-RPC, chan liet ke user', !apply_filters('xmlrpc_enabled', true) && apply_filters('wp_sitemaps_add_provider', 'x', 'users') === false);
// UI 2.0 (0.6.0)
$tv = wc_create_order(); $tv->set_status('pending'); $tv->update_meta_data('_tvn_hold_deadline', time() + 3600); $tv->save();
$st1 = tvn_status_view($tv)['key'];
$tv->set_status('processing'); $tv->save(); $st2 = tvn_status_view($tv);
$tv->set_status('completed'); $tv->save(); $st3 = tvn_status_view($tv);
$tv->delete(true);
$t('trang thai giao dich anh xa dung', in_array($st1, ['cho-tt', 'het-han'], true) && $st2['key'] === 'da-tt' && $st2['ticket'] === 'Đang xuất' && $st3['key'] === 'da-xuat' && $st3['ticket'] === 'Đã xuất', "$st1/{$st2['key']}/{$st3['key']}");
$t('hotline va ten tam', tvn_business('phone') === '0865577177' && tvn_business('brand') === 'TicketVietnam');
$res2 = tvn_render_results(tvn_mock_search('HAN', 'SGN', wp_date('Y-m-d', time() + 9 * DAY_IN_SECONDS), null, 1, 0, 0), 'mock', ['tu' => 'HAN', 'den' => 'SGN', 'di' => wp_date('Y-m-d', time() + 9 * DAY_IN_SECONDS), 've' => '', 'nl' => 1, 'te' => 0, 'eb' => 0]);
$t('ket qua co cot loc, sap xep, chi tiet ve', str_contains($res2, 'data-filters') && str_contains($res2, 'data-sort-v="nhanh"') && str_contains($res2, 'tvn-fc-more') && str_contains($res2, 'data-kg='));
// dọn dẹp
foreach ($ids as $id) { $ord = wc_get_order($id); if ($ord) $ord->delete(true); as_unschedule_all_actions('tvn_expire_hold', ['order_id' => $id], 'tvn'); }
if ($old_rules === null) delete_option('tvn_fee_rules'); else update_option('tvn_fee_rules', $old_rules);
echo "KETQUA $ok qua, $fail loi\n";
