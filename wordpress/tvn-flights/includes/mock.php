<?php
/**
 * Dữ liệu mẫu, chép giản lược từ src/lib/tripota/mock.ts của bản Next.js:
 * cùng danh sách sân bay, hãng, hạng vé, công thức giá; kết quả cố định theo (chặng, ngày).
 * Kịch bản lỗi theo email liên hệ: giucho-loi, hethan-som, xuatve-loi.
 */
if (!defined('ABSPATH')) exit;

function tvn_airports() {
    return [
        'HAN' => ['Hà Nội', 'VN', 21.22, 105.81], 'SGN' => ['TP. Hồ Chí Minh', 'VN', 10.82, 106.66],
        'DAD' => ['Đà Nẵng', 'VN', 16.04, 108.2], 'CXR' => ['Nha Trang', 'VN', 11.99, 109.22],
        'PQC' => ['Phú Quốc', 'VN', 10.17, 103.99], 'HPH' => ['Hải Phòng', 'VN', 20.82, 106.72],
        'VII' => ['Vinh', 'VN', 18.74, 105.67], 'HUI' => ['Huế', 'VN', 16.4, 107.7],
        'VCA' => ['Cần Thơ', 'VN', 10.09, 105.71], 'DLI' => ['Đà Lạt', 'VN', 11.75, 108.37],
        'BMV' => ['Buôn Ma Thuột', 'VN', 12.67, 108.12], 'UIH' => ['Quy Nhơn', 'VN', 13.95, 109.04],
        'THD' => ['Thanh Hóa', 'VN', 19.9, 105.47], 'VDO' => ['Vân Đồn', 'VN', 21.12, 107.41],
        'VCS' => ['Côn Đảo', 'VN', 8.73, 106.63], 'BKK' => ['Bangkok', 'TH', 13.69, 100.75],
        'SIN' => ['Singapore', 'SG', 1.36, 103.99], 'ICN' => ['Seoul', 'KR', 37.46, 126.44],
    ];
}

function tvn_airlines() {
    return ['VJ' => 'Vietjet Air', 'VN' => 'Vietnam Airlines', 'QH' => 'Bamboo Airways', 'VU' => 'Vietravel Airlines'];
}

function tvn_distance_km($from, $to) {
    $a = tvn_airports()[$from] ?? null; $b = tvn_airports()[$to] ?? null;
    if (!$a || !$b) return 1100;
    $r = M_PI / 180;
    $h = sin(($b[2] - $a[2]) * $r / 2) ** 2 + cos($a[2] * $r) * cos($b[2] * $r) * sin(($b[3] - $a[3]) * $r / 2) ** 2;
    return 2 * 6371 * asin(sqrt($h));
}

function tvn_fares() {
    return [
        'VJ' => ['hand' => '7kg', 'fares' => [['E1', '', true, 1], ['Y', '20kg', false, 1.35], ['SB', '40kg', false, 2.6]]],
        'VN' => ['hand' => '12kg', 'fares' => [['P', '', true, 1.25], ['K', '23kg', false, 1.55], ['C', '32kg', false, 3.2]]],
        'QH' => ['hand' => '7kg', 'fares' => [['U', '', true, 1.05], ['M', '23kg', false, 1.4]]],
        'VU' => ['hand' => '7kg', 'fares' => [['L', '', true, 0.95], ['S', '20kg', false, 1.3]]],
    ];
}

/** Số ngẫu nhiên cố định theo khóa (mt_rand có seed). */
function tvn_rnd() { return mt_rand() / mt_getrandmax(); }

function tvn_base_price($from, $to, $date) {
    $km = tvn_distance_km($from, $to);
    $days = (int) round((strtotime($date . ' 00:00:00 UTC') - time()) / 86400);
    $wd = (int) gmdate('w', strtotime($date . ' 00:00:00 UTC'));
    $p = 450000 + $km * 950;
    if ($days <= 3) $p *= 1.45; elseif ($days <= 10) $p *= 1.2;
    if ($wd === 5 || $wd === 0) $p *= 1.15;
    $p *= 0.85 + tvn_rnd() * 0.5;
    return (int) (round($p / 1000) * 1000);
}

function tvn_build_leg($from, $to, $date, $carrier, $fare, $dep_min) {
    $dur = (int) round(35 + tvn_distance_km($from, $to) / 13);
    $start = sprintf('%sT%02d:%02d:00', $date, intdiv($dep_min, 60), $dep_min % 60);
    $end = gmdate('Y-m-d\TH:i:s', strtotime($start . 'Z') + $dur * 60);
    return [
        'from' => $from, 'to' => $to, 'start' => $start, 'end' => $end, 'duration' => $dur,
        'carrier' => $carrier, 'flight' => $carrier . (100 + mt_rand(0, 1299)), 'class' => $fare[0],
        'hand' => tvn_fares()[$carrier]['hand'], 'checked' => $fare[1], 'no_refund' => $fare[2],
        'seats' => mt_rand(1, 9),
    ];
}

/**
 * Tìm chuyến mẫu. Trả về danh sách lựa chọn, mỗi lựa chọn có id, chặng đi/về, giá theo loại khách.
 */
function tvn_mock_search($from, $to, $depart, $return, $adt, $chd, $inf) {
    mt_srand(crc32("$from|$to|$depart|$return"));
    $domestic = (tvn_airports()[$from][1] ?? '') === 'VN' && (tvn_airports()[$to][1] ?? '') === 'VN';
    $trunk = in_array($from, ['HAN', 'SGN', 'DAD'], true) && in_array($to, ['HAN', 'SGN', 'DAD', 'PQC', 'CXR'], true);
    $count = $domestic ? ($trunk ? 12 : 6) : 4;
    $carriers = $domestic ? ['VJ', 'VN', 'QH', 'VU'] : ['VJ', 'VN'];
    $fee = (int) get_option('tvn_service_fee', 0);
    $legs_n = $return ? 2 : 1;
    $out = [];
    for ($i = 0; $i < $count; $i++) {
        $c = $carriers[$i % count($carriers)];
        $fares = tvn_fares()[$c]['fares'];
        $fare = $fares[(int) floor(tvn_rnd() * count($fares) * 0.999)];
        $dep = 330 + (int) floor((($i + tvn_rnd()) / $count) * 990 / 5) * 5;
        $legs = [tvn_build_leg($from, $to, $depart, $c, $fare, $dep)];
        $adt_net = (int) round(tvn_base_price($from, $to, $depart) * $fare[3] / 1000) * 1000;
        if ($return) {
            $legs[] = tvn_build_leg($to, $from, $return, $c, $fare, 360 + (int) floor(tvn_rnd() * 900 / 5) * 5);
            $adt_net += (int) round(tvn_base_price($to, $from, $return) * $fare[3] / 1000) * 1000;
        }
        $chd_net = (int) round($adt_net * 0.9 / 1000) * 1000;
        $inf_net = $domestic ? 160000 * $legs_n : (int) round($adt_net * 0.15 / 1000) * 1000;
        $net = $adt_net * $adt + $chd_net * $chd + $inf_net * $inf;
        $service = $fee * ($adt + $chd) * $legs_n; // phí dịch vụ không tính em bé
        $out[] = [
            'id' => substr(md5("$from|$to|$depart|$return|$adt|$chd|$inf|$i"), 0, 12),
            'carrier' => $c, 'legs' => $legs,
            'price_adt' => $adt_net, 'price_chd' => $chd_net, 'price_inf' => $inf_net,
            'pax' => ['adt' => $adt, 'chd' => $chd, 'inf' => $inf],
            'net' => $net, 'service_fee' => $service, 'total' => $net + $service,
        ];
    }
    mt_srand(); // trả lại seed ngẫu nhiên cho phần còn lại của WordPress
    usort($out, fn($a, $b) => $a['total'] <=> $b['total']);
    return $out;
}

function tvn_mock_scenario($email) {
    foreach (['giucho-loi', 'hethan-som', 'xuatve-loi'] as $s) {
        if (stripos((string) $email, $s) !== false) return $s;
    }
    return null;
}

/** Giữ chỗ mẫu: mã 6 ký tự, hạn 3 giờ (hethan-som: 2 phút để thử tự hủy). */
function tvn_mock_hold($email) {
    $sc = tvn_mock_scenario($email);
    if ($sc === 'giucho-loi') return new WP_Error('sold_out', 'Hãng báo hết chỗ cho lựa chọn này (dữ liệu mẫu).');
    $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $code = '';
    for ($i = 0; $i < 6; $i++) $code .= $chars[random_int(0, strlen($chars) - 1)];
    return ['pnr' => $code, 'expires' => time() + ($sc === 'hethan-som' ? 120 : 3 * HOUR_IN_SECONDS)];
}

function tvn_mock_issue($email, $passengers) {
    if (tvn_mock_scenario($email) === 'xuatve-loi') return new WP_Error('issue_rejected', 'Hãng từ chối xuất vé (dữ liệu mẫu).');
    $base = substr((string) time(), -9);
    $tickets = [];
    foreach ($passengers as $i => $p) {
        if ($p['type'] === 'inf') continue;
        $tickets[] = ['number' => "738{$base}{$i}", 'name' => $p['name']];
    }
    return $tickets;
}
