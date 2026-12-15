<?php
/**
 * Kết nối Tripota Flight Hub, chép từ src/lib/tripota/* của bản Next.js.
 *
 * Cấu hình bằng hằng số trong wp-config.php (không lưu mật khẩu trong CSDL):
 *   TVN_TRIPOTA_BASE_URL, TVN_TRIPOTA_PARTNER_CODE, TVN_TRIPOTA_USERNAME, TVN_TRIPOTA_PASSWORD,
 *   TVN_TRIPOTA_SYSTEMS (mặc định "VJ,1A"), TVN_TRIPOTA_MODE ("mock" để ép dữ liệu mẫu),
 *   TVN_TRIPOTA_AGENCY_NAME / _EMAIL / _PHONE (liên hệ đại lý gửi kèm khi giữ chỗ).
 *
 * Quy tắc cứng: không hàm nào gọi book với autoIssue=true. Chỉ issueticket mới trừ tiền,
 * và chỉ được gọi từ tvn_issue_ticket() sau khi đơn đã thanh toán.
 */
if (!defined('ABSPATH')) exit;

const TVN_TP_SYSTEMS = ['VJ', '1A', 'TH', 'AK'];

class TVN_Tripota_Error extends Exception {
    public $tp_code;
    public $http;
    public function __construct($message, $tp_code = null, $http = null) {
        parent::__construct($message);
        $this->tp_code = $tp_code;
        $this->http = $http;
    }
    /** Lỗi chắc chắn (HTTP 200 status=false hoặc 4xx): hãng chưa xử lý. Lỗi mạng/5xx thì chưa biết. */
    public function definite() { return is_int($this->http) && $this->http < 500; }
}

function tvn_tp_cfg($key) {
    $c = 'TVN_TRIPOTA_' . $key;
    return defined($c) ? (string) constant($c) : '';
}

/** live khi đủ cấu hình và không ép TVN_TRIPOTA_MODE=mock. */
function tvn_tp_mode() {
    if (tvn_tp_cfg('MODE') === 'mock') return 'mock';
    foreach (['BASE_URL', 'PARTNER_CODE', 'USERNAME', 'PASSWORD'] as $k) if (tvn_tp_cfg($k) === '') return 'mock';
    return 'live';
}

function tvn_tp_systems() {
    $list = array_values(array_intersect(array_map('trim', explode(',', strtoupper(tvn_tp_cfg('SYSTEMS') ?: 'VJ,1A'))), TVN_TP_SYSTEMS));
    return $list ?: ['VJ'];
}

/** Nhật ký mỗi lệnh gọi (WooCommerce → Trạng thái → Nhật ký, nguồn tvn-tripota). Không ghi token, mật khẩu. */
function tvn_tp_log($command, $ok, $ms, $error = '', $pnr = '') {
    if (!function_exists('wc_get_logger')) return;
    $msg = sprintf('%s %s %dms%s%s', $command, $ok ? 'ok' : 'LỖI', $ms, $pnr ? " pnr=$pnr" : '', $error ? " $error" : '');
    wc_get_logger()->log($ok ? 'info' : 'error', $msg, ['source' => 'tvn-tripota']);
}

function tvn_tp_url($path) { return rtrim(tvn_tp_cfg('BASE_URL'), '/') . $path; }

function tvn_tp_args($body, $token = null, $timeout = 35) {
    $h = ['Content-Type' => 'application/json', 'Accept' => 'application/json'];
    if ($token) $h['Authorization'] = 'Bearer ' . $token;
    return ['method' => 'POST', 'headers' => $h, 'body' => wp_json_encode($body), 'timeout' => $timeout];
}

/** Đọc phản hồi: trả [http, data] hoặc ném lỗi mạng (http = null). */
function tvn_tp_read($res) {
    if (is_wp_error($res)) throw new TVN_Tripota_Error('Không kết nối được hệ thống đặt chỗ (' . $res->get_error_message() . ')', null, null);
    $http = (int) wp_remote_retrieve_response_code($res);
    $text = wp_remote_retrieve_body($res);
    $data = $text === '' ? null : json_decode($text, true);
    if ($text !== '' && $data === null) throw new TVN_Tripota_Error("Phản hồi không phải JSON (HTTP $http)", null, $http);
    return [$http, $data];
}

function tvn_tp_error_4xx($http, $data) {
    $first = $data['errors'][0] ?? null;
    $msg = $first['errorCode']['message'] ?? ($first['description'] ?? "Tripota trả HTTP $http");
    return new TVN_Tripota_Error($msg, $first['errorCode']['id'] ?? null, $http);
}

/** Token 24 giờ, nhớ trong transient; làm mới sớm 10 phút. */
function tvn_tp_token($force = false) {
    $t = $force ? false : get_transient('tvn_tp_token');
    if ($t && $t['exp'] - 600 > time()) return $t['value'];
    $start = microtime(true);
    try {
        [$http, $data] = tvn_tp_read(wp_remote_post(tvn_tp_url('/api/v1/sign-in'), tvn_tp_args([
            'partnerCode' => tvn_tp_cfg('PARTNER_CODE'), 'userName' => tvn_tp_cfg('USERNAME'), 'password' => tvn_tp_cfg('PASSWORD'),
        ], null, 20)));
        if ($http >= 400) throw tvn_tp_error_4xx($http, $data);
        if (empty($data['accessToken'])) throw new TVN_Tripota_Error('Đăng nhập Tripota không trả token', null, $http);
    } catch (TVN_Tripota_Error $e) {
        tvn_tp_log('sign-in', false, (microtime(true) - $start) * 1000, $e->getMessage());
        throw $e;
    }
    $exp = !empty($data['expiresAt']) ? strtotime($data['expiresAt']) : time() + (int) ($data['expiresIn'] ?? 86400);
    set_transient('tvn_tp_token', ['value' => $data['accessToken'], 'exp' => $exp], max(60, $exp - time()));
    tvn_tp_log('sign-in', true, (microtime(true) - $start) * 1000);
    return $data['accessToken'];
}

/** Gọi một lệnh. Kiểm tra cả hai dạng lỗi: HTTP 4xx và HTTP 200 + status=false. */
function tvn_tp_call($command, $path, $body, $pnr = '', $retried = false) {
    $start = microtime(true);
    try {
        [$http, $data] = tvn_tp_read(wp_remote_post(tvn_tp_url($path), tvn_tp_args($body, tvn_tp_token())));
        if ($http === 401 && !$retried) {
            delete_transient('tvn_tp_token');
            return tvn_tp_call($command, $path, $body, $pnr, true);
        }
        if ($http >= 400) throw tvn_tp_error_4xx($http, $data);
        if (is_array($data) && array_key_exists('status', $data) && $data['status'] === false) {
            throw new TVN_Tripota_Error($data['error']['message'] ?? 'Tripota trả status=false', $data['error']['id'] ?? null, 200);
        }
    } catch (TVN_Tripota_Error $e) {
        tvn_tp_log($command, false, (microtime(true) - $start) * 1000, $e->getMessage(), $pnr);
        throw $e;
    }
    tvn_tp_log($command, true, (microtime(true) - $start) * 1000, '', $pnr ?: ($data['bookingCode'] ?? ''));
    return $data;
}

/** Ngày bay từ hôm nay đến hôm nay + 365 ngày (giờ Việt Nam). */
function tvn_tp_date_error($date) {
    $today = wp_date('Y-m-d', null, new DateTimeZone('Asia/Ho_Chi_Minh'));
    if ($date < $today) return 'Ngày bay đã qua.';
    if ($date > gmdate('Y-m-d', strtotime($today . ' +365 days'))) return 'Chỉ tìm được chuyến trong vòng 365 ngày tới.';
    return null;
}

/** Thời gian Tripota: "ddMMyyyy HHmm" hoặc ISO không múi giờ (coi là giờ Việt Nam). Trả timestamp hoặc null. */
function tvn_tp_time($v) {
    $v = trim((string) $v);
    if ($v === '') return null;
    if (preg_match('/^(\d{2})(\d{2})(\d{4}) (\d{2})(\d{2})$/', $v, $m)) return strtotime("{$m[3]}-{$m[2]}-{$m[1]}T{$m[4]}:{$m[5]}:00+07:00") ?: null;
    if (preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/', $v)) return strtotime($v . (strlen($v) === 16 ? ':00' : '') . '+07:00') ?: null;
    return strtotime($v) ?: null;
}

/** Giờ địa phương dạng Y-m-d\TH:i:s (giờ Việt Nam) để hiển thị như dữ liệu mẫu. */
function tvn_tp_local($v) {
    $t = tvn_tp_time($v);
    return $t ? wp_date('Y-m-d\TH:i:s', $t, new DateTimeZone('Asia/Ho_Chi_Minh')) : '';
}

function tvn_tp_public_message($e) {
    if ($e instanceof TVN_Tripota_Error) {
        if ($e->http === null) return 'Không kết nối được hệ thống đặt chỗ, vui lòng thử lại.';
        // Lỗi phía máy chủ hoặc thông báo kỹ thuật: không đưa nguyên văn cho khách (chi tiết đã ghi nhật ký).
        if ($e->http >= 500 || preg_match('/tripota|json|http|token|exception|stack/i', $e->getMessage())) return 'Hệ thống đặt chỗ đang bận, vui lòng thử lại sau ít phút.';
        return $e->getMessage();
    }
    return 'Không kết nối được hệ thống đặt chỗ.';
}

// ---------------- Tìm chuyến ----------------

/**
 * Tìm trên mọi hệ đã cấu hình, song song; gộp, bỏ hạng hết chỗ, cộng phí dịch vụ, sắp theo giá.
 * Nhớ 5 phút cho cùng yêu cầu (tỉ lệ tra/đặt 500:1). Trả ['offers' => [...], 'errors' => [hệ => lỗi], 'mode' => ...].
 */
function tvn_search_flights($q) {
    do_action('tvn_after_search', $q);
    $mode = tvn_tp_mode();
    $systems = $mode === 'live' ? tvn_tp_systems() : ['MOCK'];
    $rules = tvn_fee_rules();
    $key = 'tvn_search_' . md5(wp_json_encode([$mode, $systems, $q, $rules]));
    $hit = get_transient($key);
    if ($hit) return $hit;

    $errors = [];
    $offers = [];
    if ($mode === 'mock') {
        $offers = tvn_mock_search($q['tu'], $q['den'], $q['di'], $q['ve'] ?: null, $q['nl'], $q['te'], $q['eb']);
        foreach ($offers as &$o) { $o['mode'] = 'mock'; $o['system'] = 'MOCK'; }
        unset($o);
    } else {
        // Mỗi IP tối đa 30 lần tìm mới (không tính lần lấy từ bộ nhớ) trong 10 phút, tránh bot làm cạn hạn mức Tripota.
        if (!(defined('WP_CLI') && WP_CLI) && !current_user_can('manage_woocommerce') && !tvn_rate_ok('search', (int) apply_filters('tvn_search_rate', 30), 10 * MINUTE_IN_SECONDS)) {
            throw new TVN_Tripota_Error('Bạn đã tìm nhiều lần trong thời gian ngắn, vui lòng thử lại sau ít phút.', 'RATE', 429);
        }
        foreach (tvn_tp_search_multi($systems, $q) as $system => $r) {
            if ($r instanceof Exception) { $errors[$system] = tvn_tp_public_message($r); continue; }
            foreach (tvn_tp_normalize($r, $q) as $o) $offers[] = $o;
        }
        if (count($errors) === count($systems)) throw new TVN_Tripota_Error(reset($errors), null, 502);
    }
    foreach ($offers as &$o) {
        $o['id'] = bin2hex(random_bytes(6));
        $o = tvn_apply_fee($o, $rules);
    }
    unset($o);
    usort($offers, fn($a, $b) => $a['total'] <=> $b['total']);
    tvn_save_offers($offers);
    if ($mode === 'live' && $offers && empty($q['ve']) && $q['nl'] == 1 && !$q['te'] && !$q['eb']) {
        set_transient('tvn_route_min_' . $q['tu'] . $q['den'] . $q['di'], $offers[0]['total'], 6 * HOUR_IN_SECONDS);
    }
    $public = array_map('tvn_offer_public', $offers);
    $result = ['offers' => $public, 'errors' => $errors, 'mode' => $mode];
    if (!$errors) set_transient($key, $result, 5 * MINUTE_IN_SECONDS);
    return $result;
}

/** Bản lựa chọn đưa ra trang (không có flightValue). */
function tvn_offer_public($o) { unset($o['secret']); return $o; }

/** Gọi search song song cho nhiều hệ. Trả [hệ => dữ liệu hoặc Exception]. */
function tvn_tp_search_multi($systems, $q) {
    $flights = [['leg' => 1, 'startPoint' => $q['tu'], 'endPoint' => $q['den'], 'departDate' => $q['di'], 'preferCabin' => 'Y']];
    if (!empty($q['ve'])) $flights[] = ['leg' => 2, 'startPoint' => $q['den'], 'endPoint' => $q['tu'], 'departDate' => $q['ve'], 'preferCabin' => 'Y'];
    $out = [];
    try { $token = tvn_tp_token(); } catch (TVN_Tripota_Error $e) { return array_fill_keys($systems, $e); }
    $reqs = [];
    foreach ($systems as $s) {
        $reqs[$s] = [
            'url' => tvn_tp_url('/api/v1/flight/search'), 'type' => 'POST',
            'headers' => ['Content-Type' => 'application/json', 'Accept' => 'application/json', 'Authorization' => 'Bearer ' . $token],
            'data' => wp_json_encode(['system' => $s, 'adt' => $q['nl'], 'chd' => $q['te'], 'inf' => $q['eb'], 'flights' => $flights]),
        ];
    }
    $start = microtime(true);
    $responses = WpOrg\Requests\Requests::request_multiple($reqs, ['timeout' => 35, 'connect_timeout' => 10, 'verify' => ABSPATH . WPINC . '/certificates/ca-bundle.crt']);
    foreach ($responses as $s => $r) {
        $ms = (microtime(true) - $start) * 1000;
        try {
            if ($r instanceof Exception) throw new TVN_Tripota_Error('Không kết nối được hệ ' . $s . ' (' . $r->getMessage() . ')', null, null);
            $http = (int) $r->status_code;
            if ($http === 401) { // token hết hạn giữa chừng: gọi lại riêng hệ này
                delete_transient('tvn_tp_token');
                $out[$s] = tvn_tp_search_one($s, json_decode($reqs[$s]['data'], true));
                continue;
            }
            $data = json_decode($r->body, true);
            if ($http >= 400) throw tvn_tp_error_4xx($http, $data);
            if (!is_array($data)) throw new TVN_Tripota_Error("Phản hồi không đọc được (HTTP $http)", null, $http);
            $has = false; $failed = null;
            foreach ($data as $b) { if (!empty($b['fareDatas'])) $has = true; if (($b['status'] ?? null) === false) $failed = $b; }
            if ($failed && !$has) throw new TVN_Tripota_Error($failed['error']['message'] ?? 'Tripota trả status=false', $failed['error']['id'] ?? null, 200);
            tvn_tp_log("search $s", true, $ms);
            $out[$s] = $data;
        } catch (TVN_Tripota_Error $e) {
            tvn_tp_log("search $s", false, $ms, $e->getMessage());
            $out[$s] = $e;
        }
    }
    return $out;
}

function tvn_tp_search_one($system, $body) {
    try {
        $data = tvn_tp_call("search $system", '/api/v1/flight/search', $body);
        return is_array($data) ? $data : new TVN_Tripota_Error('Phản hồi không đọc được', null, 200);
    } catch (TVN_Tripota_Error $e) {
        return $e;
    }
}

/**
 * Chuyển phản hồi search thành lựa chọn theo dạng của plugin (giống dữ liệu mẫu).
 *
 * Một option có thể chứa nhiều chuyến cho cùng một chiều (Flight.leg: 0 chiều đi, 1 chiều về), ví dụ 1A trả
 * 3 giờ bay khác nhau cùng một giá: mỗi tổ hợp một chuyến cho mỗi chiều là một lựa chọn đặt được.
 * Khứ hồi mà hệ trả giá riêng từng chiều (mỗi option chỉ có một chiều): ghép chiều đi với chiều về, cộng giá.
 * Bỏ chuyến hết chỗ (seatAvl <= 0). flightValue chỉ nằm trong 'secret', không ra trình duyệt.
 */
function tvn_tp_normalize($blocks, $q) {
    $want = empty($q['ve']) ? 1 : 2;
    $pax = ['adt' => $q['nl'], 'chd' => $q['te'], 'inf' => $q['eb']];
    $out = [];
    $halves = [0 => [], 1 => []];
    foreach ((array) $blocks as $block) {
        if (($block['status'] ?? null) === false) continue;
        $system = $block['system'] ?? '?';
        foreach ((array) ($block['fareDatas'] ?? []) as $fare) {
            $price = [
                'adt' => (int) round($fare['priceAdt'] ?? 0), 'chd' => (int) round($fare['priceChd'] ?? 0),
                'inf' => (int) round($fare['priceInf'] ?? 0), 'net' => (int) round($fare['totalPrice'] ?? 0),
            ];
            foreach ((array) ($fare['options'] ?? []) as $opt) {
                $by_leg = [];
                foreach ((array) ($opt['flights'] ?? []) as $f) {
                    $leg = tvn_tp_leg($f);
                    if ($leg) $by_leg[(int) ($f['leg'] ?? 0)][] = [$leg, $f['flightValue'] ?? ''];
                }
                ksort($by_leg);
                if (!$by_leg) continue;
                if (count($by_leg) === $want) {
                    foreach (array_slice(tvn_tp_combos(array_values($by_leg)), 0, 8) as $combo) {
                        $out[] = tvn_tp_offer($system, $combo, $price, $pax, $opt, $fare);
                    }
                } elseif ($want === 2 && count($by_leg) === 1) {
                    $leg_no = array_key_first($by_leg) ? 1 : 0;
                    foreach (array_slice($by_leg[array_key_first($by_leg)], 0, 8) as $one) {
                        $halves[$leg_no][] = ['system' => $system, 'combo' => [$one], 'price' => $price, 'opt' => $opt, 'fare' => $fare];
                    }
                }
            }
        }
    }
    if ($halves[0] && $halves[1]) { // khứ hồi giá từng chiều: 15 chiều đi rẻ nhất × 4 chiều về rẻ nhất
        foreach ($halves as &$h) usort($h, fn($a, $b) => $a['price']['net'] <=> $b['price']['net']);
        unset($h);
        foreach (array_slice($halves[0], 0, 15) as $go) {
            foreach (array_slice(array_values(array_filter($halves[1], fn($r) => $r['system'] === $go['system'])), 0, 4) as $back) {
                $price = [];
                foreach (['adt', 'chd', 'inf', 'net'] as $k) $price[$k] = $go['price'][$k] + $back['price'][$k];
                $out[] = tvn_tp_offer($go['system'], array_merge($go['combo'], $back['combo']), $price, $pax, $go['opt'], $go['fare']);
            }
        }
    }
    return $out;
}

/** Một chuyến (Flight) → chặng của plugin; null nếu hết chỗ. */
function tvn_tp_leg($f) {
    $segs = (array) ($f['segments'] ?? []);
    if (!$segs || min(array_map(fn($s) => (int) ($s['seatAvl'] ?? 0), $segs)) <= 0) return null;
    $first = $segs[0];
    return [
        'from' => $f['startPoint'] ?? '', 'to' => $f['endPoint'] ?? '',
        'start' => tvn_tp_local($f['startDate'] ?? ''), 'end' => tvn_tp_local($f['endDate'] ?? ''),
        'duration' => (int) ($f['duration'] ?? 0) ?: (int) round(((tvn_tp_time($f['endDate'] ?? '') ?: 0) - (tvn_tp_time($f['startDate'] ?? '') ?: 0)) / 60),
        'stops' => isset($f['stopNum']) ? (int) $f['stopNum'] : max(0, count($segs) - 1),
        'carrier' => $first['marketingCarrier'] ?? '',
        'flight' => implode(', ', array_map(fn($s) => ($s['marketingCarrier'] ?? '') . ($s['flightNumber'] ?? ''), $segs)),
        'class' => $first['fareClass'] ?? '',
        'hand' => $first['handBaggage'] ?? '',
        'checked' => $first['freeBaggage'] ?? '',
        'no_refund' => !empty($f['noRefund']),
        'seats' => min(array_map(fn($s) => (int) $s['seatAvl'], $segs)),
    ];
}

/** Tích Descartes: mỗi chiều chọn một chuyến. */
function tvn_tp_combos($groups) {
    $acc = [[]];
    foreach ($groups as $g) {
        $next = [];
        foreach ($acc as $prefix) foreach ($g as $item) $next[] = array_merge($prefix, [$item]);
        $acc = $next;
        if (count($acc) > 50) break;
    }
    return $acc;
}

function tvn_tp_offer($system, $combo, $price, $pax, $opt, $fare) {
    $legs = array_column($combo, 0);
    return [
        'mode' => 'live', 'system' => $system, 'carrier' => $legs[0]['carrier'], 'legs' => $legs,
        'price_adt' => $price['adt'], 'price_chd' => $price['chd'], 'price_inf' => $price['inf'],
        'pax' => $pax, 'net' => $price['net'],
        'secret' => [
            'system' => $system,
            'flight_values' => array_column($combo, 1),
            // GDS (1A, 1B, 1G) cần hãng tính giá: hãng bán của chặng đầu.
            'validating' => preg_match('/^1[ABG]$/', $system) ? $legs[0]['carrier'] : null,
        ],
    ];
}

// ---------------- Kiểm giá, giữ chỗ, xuất vé, hủy ----------------

/** Kiểm tra lại giá nhập bằng select. Trả giá nhập mới (đồng) và cờ nội địa. */
function tvn_tp_check($offer) {
    if (($offer['mode'] ?? 'mock') !== 'live') return ['net' => $offer['net'], 'domestic' => tvn_offer_domestic($offer)];
    $s = $offer['secret'];
    $body = ['system' => $s['system'], 'flightValues' => $s['flight_values']];
    if (!empty($s['validating'])) $body['validatingCarrier'] = $s['validating'];
    $r = tvn_tp_call('select', '/api/v1/flight/select', $body);
    $net = $r['totalPrice'] ?? ($r['fareDatas'][0]['totalPrice'] ?? $offer['net']);
    $dom = $r['fareDatas'][0]['isDomestic'] ?? null;
    return ['net' => (int) round($net), 'domestic' => $dom === null ? tvn_offer_domestic($offer) : (bool) $dom];
}

/** Liên hệ gửi Tripota: đại lý là contact, khách là guestContact. */
function tvn_tp_contacts($c) {
    $guest = ['name' => strtoupper(remove_accents($c['name'])), 'phone' => $c['phone'], 'email' => $c['email'], 'country' => 'VN', 'receiveEmail' => false, 'language' => 'vi'];
    $agency = tvn_tp_cfg('AGENCY_NAME') && tvn_tp_cfg('AGENCY_EMAIL') && tvn_tp_cfg('AGENCY_PHONE')
        ? ['name' => tvn_tp_cfg('AGENCY_NAME'), 'phone' => tvn_tp_cfg('AGENCY_PHONE'), 'email' => tvn_tp_cfg('AGENCY_EMAIL'), 'country' => 'VN', 'receiveEmail' => false, 'language' => 'vi']
        : $guest;
    return [$agency, $guest];
}

/** Hành khách theo định dạng Tripota: người lớn, trẻ em, em bé; em bé gắn lần lượt với người lớn 1, 2, ... */
function tvn_tp_passengers($list) {
    $ordered = array_merge(
        array_values(array_filter($list, fn($p) => $p['type'] === 'adt')),
        array_values(array_filter($list, fn($p) => $p['type'] === 'chd')),
        array_values(array_filter($list, fn($p) => $p['type'] === 'inf'))
    );
    $inf = 0; $out = [];
    foreach ($ordered as $i => $p) {
        $male = ($p['gt'] ?? 'M') === 'M';
        $row = [
            'index' => $i + 1, 'type' => strtoupper($p['type']),
            'title' => $p['type'] === 'adt' ? ($male ? 'MR' : 'MS') : ($male ? 'MSTR' : 'MISS'),
            'surname' => $p['ho'], 'givenName' => $p['ten'], 'gender' => $male, 'dateOfBirth' => $p['ns'],
        ];
        if ($p['type'] === 'inf') $row['parentId'] = ++$inf;
        if (!empty($p['hc'])) {
            $row['document'] = ['type' => 'P', 'number' => $p['hc'], 'national' => $p['qt'], 'issueCountry' => $p['qt'],
                'expiryDate' => $p['hhc'], 'surName' => $p['ho'], 'givenName' => $p['ten'], 'dateOfBirth' => $p['ns'], 'gender' => $male];
        }
        $out[] = $row;
    }
    return $out;
}

/** Giữ chỗ (book, autoIssue=false). Trả ['pnr', 'net', 'expires'] hoặc ném lỗi. */
function tvn_tp_hold($offer, $contact, $passengers) {
    if (($offer['mode'] ?? 'mock') !== 'live') {
        $h = tvn_mock_hold($contact['email']);
        if (is_wp_error($h)) throw new TVN_Tripota_Error($h->get_error_message(), 'MOCK', 200);
        return ['pnr' => $h['pnr'], 'net' => $offer['net'], 'expires' => $h['expires']];
    }
    [$agency, $guest] = tvn_tp_contacts($contact);
    $r = tvn_tp_call('book', '/api/v1/flight/book', [
        'system' => $offer['secret']['system'], 'flightValues' => $offer['secret']['flight_values'],
        'contact' => $agency, 'guestContact' => $guest, 'passengers' => tvn_tp_passengers($passengers),
        'autoIssue' => false, // KHÔNG BAO GIỜ đổi: true là xuất vé, trừ tiền thật
    ]);
    if (empty($r['bookingCode'])) throw new TVN_Tripota_Error('Tripota không trả mã đặt chỗ', null, 200);
    $exp = tvn_tp_time($r['expirationDate'] ?? '') ?: tvn_tp_time($r['timePurchase'] ?? '');
    return ['pnr' => $r['bookingCode'], 'net' => (int) round($r['totalAmount'] ?? $offer['net']), 'expires' => $exp ?: time() + 2 * HOUR_IN_SECONDS];
}

/** Vé Tripota → dạng của plugin. */
function tvn_tp_tickets($list) {
    $out = [];
    foreach ((array) $list as $t) {
        if (empty($t['ticketNumber'])) continue;
        $out[] = ['number' => $t['ticketNumber'], 'name' => trim(($t['surname'] ?? '') . ' ' . ($t['givenName'] ?? '')), 'type' => $t['passengerType'] ?? ''];
    }
    return $out;
}

/** Đọc trạng thái đặt chỗ trên hãng (chỉ đọc). */
function tvn_tp_retrieve($order) {
    if ($order->get_meta('_tvn_mode') !== 'live') return ['status' => 'OK', 'tickets' => [], 'expires' => null];
    $pnr = $order->get_meta('_tvn_pnr');
    $r = tvn_tp_call('retrieve', '/api/v1/flight/retrieve', ['system' => $order->get_meta('_tvn_system'), 'bookingCode' => $pnr, 'showFaceBooking' => false, 'hiddenFare' => false], $pnr);
    return ['status' => $r['bookingStatus'] ?? null, 'tickets' => tvn_tp_tickets($r['tickets'] ?? []), 'expires' => tvn_tp_time($r['expirationDate'] ?? '')];
}

/** Xuất vé: TRỪ TIỀN THẬT. Chỉ gọi từ tvn_issue_ticket(). Không tự thử lại khi lỗi mạng. */
function tvn_tp_issue($order) {
    $pnr = $order->get_meta('_tvn_pnr');
    $r = tvn_tp_call('issueticket', '/api/v1/flight/issueticket', ['system' => $order->get_meta('_tvn_system'), 'bookingCode' => $pnr], $pnr);
    return tvn_tp_tickets($r['tickets'] ?? []);
}

function tvn_tp_cancel($order) {
    if ($order->get_meta('_tvn_mode') !== 'live') return;
    $pnr = $order->get_meta('_tvn_pnr');
    tvn_tp_call('cancelbooking', '/api/v1/flight/cancelbooking', ['system' => $order->get_meta('_tvn_system'), 'bookingCode' => $pnr], $pnr);
}

// ---------------- Phí dịch vụ ----------------

/**
 * Chính sách phí (WooCommerce → Vé máy bay). Mỗi chính sách: mức mỗi khách mỗi chiều theo loại khách.
 * Chọn chính sách cụ thể nhất: hãng cụ thể > phạm vi cụ thể > ưu tiên. Không có chính sách nào khớp: phí 0.
 */
function tvn_fee_rules() {
    $rules = get_option('tvn_fee_rules', null);
    if ($rules === null) { // chuyển từ mức phí đơn của bản thử
        $old = (int) get_option('tvn_service_fee', 0);
        $rules = $old > 0 ? [['id' => 'r1', 'name' => 'Mặc định', 'active' => true, 'airline' => '', 'scope' => 'ALL', 'adt' => $old, 'chd' => $old, 'inf' => 0, 'from' => '', 'to' => '', 'priority' => 0]] : [];
    }
    return is_array($rules) ? $rules : [];
}

function tvn_offer_domestic($offer) {
    $ap = tvn_airports();
    foreach ($offer['legs'] as $l) if (($ap[$l['from']][1] ?? '') !== 'VN' || ($ap[$l['to']][1] ?? '') !== 'VN') return false;
    return true;
}

function tvn_pick_fee_rule($rules, $airline, $domestic, $now) {
    $scope = $domestic ? 'DOMESTIC' : 'INTERNATIONAL';
    $today = wp_date('Y-m-d', $now);
    $best = null; $best_score = -INF;
    foreach ($rules as $r) {
        if (empty($r['active'])) continue;
        if (!empty($r['airline']) && strtoupper($r['airline']) !== strtoupper((string) $airline)) continue;
        if ($r['scope'] !== 'ALL' && $r['scope'] !== $scope) continue;
        if (!empty($r['from']) && $r['from'] > $today) continue;
        if (!empty($r['to']) && $r['to'] < $today) continue;
        $score = (!empty($r['airline']) ? 2e9 : 0) + ($r['scope'] !== 'ALL' ? 1e9 : 0) + max(-1e8, min(1e8, (int) $r['priority']));
        if ($score > $best_score || ($score === $best_score && $best && strcmp($r['id'], $best['id']) < 0)) { $best = $r; $best_score = $score; }
    }
    return $best;
}

/** Cộng phí vào lựa chọn: service_fee, fee_per (mỗi khách theo loại, đã nhân số chiều), total = net + phí. */
function tvn_apply_fee($o, $rules) {
    $rule = tvn_pick_fee_rule($rules, $o['carrier'], tvn_offer_domestic($o), time());
    $legs = max(1, count($o['legs']));
    $per = $rule ? ['adt' => (int) $rule['adt'] * $legs, 'chd' => (int) $rule['chd'] * $legs, 'inf' => (int) $rule['inf'] * $legs] : ['adt' => 0, 'chd' => 0, 'inf' => 0];
    $o['fee_per'] = $per;
    $o['fee_rule'] = $rule ? $rule['name'] : '';
    $o['service_fee'] = $per['adt'] * $o['pax']['adt'] + $per['chd'] * $o['pax']['chd'] + $per['inf'] * $o['pax']['inf'];
    $o['total'] = $o['net'] + $o['service_fee'];
    return $o;
}
