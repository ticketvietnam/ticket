<?php
/**
 * Luồng đặt vé 5 bước, theo bản demo GitLab (booking-step-state.ts, booking-checkout.tsx):
 *   0 Chọn vé → 1 Hành khách → 2 Liên hệ → 3 Kiểm tra → 4 Xác nhận.
 * Mỗi bước có địa chỉ riêng (?buoc=...), chỉ vào được bước đã mở khóa, máy chủ kiểm tra từng bước.
 * Sửa một bước đã qua thì các bước sau phải đi lại (giống "invalidate" của demo).
 * Bản nháp (hành khách, liên hệ) giữ trong transient 60 phút, khóa bằng mã ngẫu nhiên ?dh=.
 * Khác demo: bước Kiểm tra giữ chỗ thật (tạo đơn WooCommerce), bước Xác nhận có nút thanh toán.
 */
if (!defined('ABSPATH')) exit;

const TVN_STEPS = ['chon-ve' => 'Chọn vé', 'hanh-khach' => 'Hành khách', 'lien-he' => 'Liên hệ', 'kiem-tra' => 'Kiểm tra', 'xac-nhan' => 'Xác nhận'];
const TVN_PAX_LABEL = ['adt' => 'Người lớn', 'chd' => 'Trẻ em', 'inf' => 'Em bé'];

function tvn_phone_countries() {
    return ['VN' => ['Việt Nam', '84'], 'US' => ['Hoa Kỳ', '1'], 'KR' => ['Hàn Quốc', '82'], 'JP' => ['Nhật Bản', '81'], 'CN' => ['Trung Quốc', '86'],
        'TW' => ['Đài Loan', '886'], 'SG' => ['Singapore', '65'], 'TH' => ['Thái Lan', '66'], 'MY' => ['Malaysia', '60'], 'AU' => ['Úc', '61'],
        'FR' => ['Pháp', '33'], 'DE' => ['Đức', '49'], 'GB' => ['Anh', '44'], 'CA' => ['Canada', '1']];
}

function tvn_draft_get($id) {
    $id = preg_replace('/[^a-f0-9]/', '', (string) $id);
    $d = $id ? get_transient('tvn_draft_' . $id) : false;
    if ($d) $d['id'] = $id;
    return $d;
}
function tvn_draft_save($d) { set_transient('tvn_draft_' . $d['id'], $d, HOUR_IN_SECONDS); }

function tvn_step_url($d, $slug) {
    return tvn_page_url('tvn_page_book', ['dh' => $d['id'], 'buoc' => $slug]);
}

/** Danh sách khách theo loại, mỗi khách một chỗ nhập. */
function tvn_pax_slots($offer) {
    $slots = [];
    foreach (['adt', 'chd', 'inf'] as $t) for ($n = 1; $n <= $offer['pax'][$t]; $n++) $slots[] = ['type' => $t, 'label' => TVN_PAX_LABEL[$t] . ' ' . $n];
    return $slots;
}

/** Địa chỉ trang kết quả của lựa chọn đang đặt (để "Đổi chuyến"). */
function tvn_offer_search_url($offer) {
    $l = $offer['legs'];
    return add_query_arg(['tu' => $l[0]['from'], 'den' => $l[0]['to'], 'di' => substr($l[0]['start'], 0, 10),
        've' => isset($l[1]) ? substr($l[1]['start'], 0, 10) : '', 'nl' => $offer['pax']['adt'], 'te' => $offer['pax']['chd'],
        'eb' => $offer['pax']['inf'], 'tim' => 1], tvn_page_url('tvn_page_search'));
}

function tvn_age_on($birth, $on) {
    return (new DateTime($birth))->diff(new DateTime($on))->y;
}

/** Kiểm tra hành khách. Trả về [danh sách đã chuẩn hóa, lỗi theo id trường]. */
function tvn_validate_pax($raw, $offer) {
    $dep = substr($offer['legs'][0]['start'], 0, 10);
    $last = substr(end($offer['legs'])['start'], 0, 10);
    $out = []; $err = [];
    $intl = !tvn_offer_domestic($offer);
    foreach (tvn_pax_slots($offer) as $i => $slot) {
        $r = $raw[$i] ?? [];
        $ho = trim(preg_replace('/\s+/', ' ', strtoupper(remove_accents(sanitize_text_field(wp_unslash($r['ho'] ?? ''))))));
        $ten = trim(preg_replace('/\s+/', ' ', strtoupper(remove_accents(sanitize_text_field(wp_unslash($r['ten'] ?? ''))))));
        $ns = sanitize_text_field($r['ns'] ?? '');
        if (!preg_match('/^[A-Z]+( [A-Z]+)*$/', $ho) || strlen($ho) > 30) $err["pax-$i-ho"] = 'Nhập họ không dấu, chỉ chữ cái.';
        if (!preg_match('/^[A-Z]+( [A-Z]+)*$/', $ten) || strlen($ten) > 40) $err["pax-$i-ten"] = 'Nhập tên đệm và tên không dấu, chỉ chữ cái.';
        $d = DateTime::createFromFormat('!Y-m-d', $ns);
        if (!$d || $d->format('Y-m-d') !== $ns || $ns < '1900-01-01' || $ns > $dep) {
            $err["pax-$i-ns"] = 'Nhập ngày sinh hợp lệ.';
        } else {
            $age = tvn_age_on($ns, $dep);
            if ($slot['type'] === 'adt' && $age < 12) $err["pax-$i-ns"] = 'Người lớn phải đủ 12 tuổi vào ngày bay.';
            if ($slot['type'] === 'chd' && ($age < 2 || tvn_age_on($ns, $last) >= 12)) $err["pax-$i-ns"] = 'Trẻ em từ 2 đến dưới 12 tuổi trong suốt hành trình.';
            if ($slot['type'] === 'inf' && tvn_age_on($ns, $last) >= 2) $err["pax-$i-ns"] = 'Em bé phải dưới 2 tuổi trong suốt hành trình.';
            if ($slot['type'] === 'inf' && (new DateTime($ns))->modify('+14 days')->format('Y-m-d') > $dep) $err["pax-$i-ns"] = 'Em bé phải đủ 14 ngày tuổi vào ngày bay.';
        }
        $gt = in_array($r['gt'] ?? '', ['M', 'F'], true) ? $r['gt'] : '';
        if (!$gt) $err["pax-$i-gt"] = 'Chọn giới tính.';
        $row = ['type' => $slot['type'], 'ho' => $ho, 'ten' => $ten, 'ns' => $ns, 'gt' => $gt, 'name' => trim("$ho $ten")];
        if ($intl) { // chuyến quốc tế: hộ chiếu bắt buộc, còn hạn quá ngày bay cuối
            $hc = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($r['hc'] ?? '')));
            $qt = strtoupper(preg_replace('/[^A-Za-z]/', '', (string) ($r['qt'] ?? 'VNM')));
            $hhc = sanitize_text_field($r['hhc'] ?? '');
            if (!preg_match('/^[A-Z0-9]{6,12}$/', $hc)) $err["pax-$i-hc"] = 'Nhập số hộ chiếu (6–12 chữ và số).';
            if (!preg_match('/^[A-Z]{3}$/', $qt)) $err["pax-$i-qt"] = 'Nhập mã quốc tịch 3 chữ, ví dụ VNM.';
            $hd = DateTime::createFromFormat('!Y-m-d', $hhc);
            if (!$hd || $hd->format('Y-m-d') !== $hhc || $hhc <= $last) $err["pax-$i-hhc"] = 'Hộ chiếu phải còn hạn sau ngày bay cuối.';
            $row += ['hc' => $hc, 'qt' => $qt, 'hhc' => $hhc];
        }
        $out[] = $row;
    }
    return [$out, $err];
}

function tvn_validate_contact($raw) {
    $c = [
        'name' => trim(preg_replace('/\s+/', ' ', sanitize_text_field(wp_unslash($raw['ht'] ?? '')))),
        'country' => strtoupper(sanitize_text_field($raw['qg'] ?? 'VN')),
        'phone_in' => trim(sanitize_text_field(wp_unslash($raw['dt'] ?? ''))),
        'email' => strtolower(trim(sanitize_email(wp_unslash($raw['em'] ?? '')))),
    ];
    $err = [];
    $countries = tvn_phone_countries();
    if (!preg_match('/^[\p{L}][\p{L} \'.-]{1,79}$/u', $c['name'])) $err['contact-ht'] = 'Nhập họ tên người liên hệ.';
    if (!isset($countries[$c['country']])) { $err['contact-qg'] = 'Chọn mã quốc gia.'; $c['country'] = 'VN'; }
    $code = $countries[$c['country']][1];
    $digits = preg_replace('/\D/', '', $c['phone_in']);
    if (str_starts_with($c['phone_in'], '+')) {
        if (!str_starts_with($digits, $code)) $err['contact-dt'] = 'Số quốc tế không khớp mã quốc gia đã chọn.';
        $digits = substr($digits, strlen($code));
    } else {
        $digits = ltrim($digits, '0');
    }
    $ok = $c['country'] === 'VN' ? preg_match('/^\d{9,10}$/', $digits) : preg_match('/^\d{6,12}$/', $digits);
    if (!$ok && empty($err['contact-dt'])) $err['contact-dt'] = 'Nhập số điện thoại hợp lệ theo mã quốc gia đã chọn.';
    $c['phone'] = '+' . $code . $digits;
    if (!is_email($c['email'])) $err['contact-em'] = 'Nhập địa chỉ email hợp lệ.';
    [$c['invoice'], $ierr] = tvn_validate_invoice($raw);
    return [$c, $err + $ierr];
}

/** Xử lý trước khi có output: tạo bản nháp, nhận form từng bước, chuyển hướng (PRG). */
$GLOBALS['tvn_flow'] = ['errors' => [], 'posted' => null];
add_action('template_redirect', function () {
    $page = (int) get_option('tvn_page_book');
    if (!$page || !is_page($page)) return;
    nocache_headers();
    header('X-Robots-Tag: noindex');
    $d = tvn_draft_get($_REQUEST['dh'] ?? '');
    if (!$d) {
        $offer = tvn_get_offer($_GET['offer'] ?? '');
        if (!$offer) return; // shortcode hiện thông báo hết hạn
        $d = ['id' => bin2hex(random_bytes(8)), 'offer' => tvn_offer_public($offer), 'unlocked' => 1, 'pax' => null, 'contact' => null, 'order' => 0, 'flash' => ''];
        tvn_draft_save($d);
        wp_safe_redirect(tvn_step_url($d, 'hanh-khach'));
        exit;
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') return;
    $step = (int) ($_POST['tvn_step'] ?? 0);
    if ($d['order'] || !wp_verify_nonce($_POST['tvn_nonce'] ?? '', 'tvn_flow_' . $d['id']) || $step < 1 || $step > 3 || $step > $d['unlocked']) {
        wp_safe_redirect(tvn_step_url($d, $d['order'] ? 'xac-nhan' : array_keys(TVN_STEPS)[$d['unlocked']]));
        exit;
    }
    $slugs = array_keys(TVN_STEPS);
    if ($step === 1) {
        [$pax, $err] = tvn_validate_pax((array) ($_POST['pax'] ?? []), $d['offer']);
        if ($err) { $GLOBALS['tvn_flow'] = ['errors' => $err, 'posted' => $pax]; return; }
        $d['unlocked'] = $pax === $d['pax'] ? max($d['unlocked'], 2) : 2;
        $d['pax'] = $pax;
    } elseif ($step === 2) {
        [$c, $err] = tvn_validate_contact((array) ($_POST['lh'] ?? []));
        if ($err) { $GLOBALS['tvn_flow'] = ['errors' => $err, 'posted' => $c]; return; }
        $d['unlocked'] = $c === $d['contact'] ? max($d['unlocked'], 3) : 3;
        $d['contact'] = $c;
    } else {
        if (empty($_POST['tvn_ack'])) { $GLOBALS['tvn_flow'] = ['errors' => ['tvn-ack' => 'Đánh dấu xác nhận đã kiểm tra thông tin.'], 'posted' => null]; return; }
        // Lựa chọn còn hiệu lực? (như mã 409 "giá thay đổi" ở demo)
        $full = tvn_get_offer($d['offer']['id']);
        if (!$full) {
            $d['flash'] = 'stale';
            tvn_draft_save($d);
            wp_safe_redirect(tvn_step_url($d, 'kiem-tra'));
            exit;
        }
        // Kiểm giá lại với hãng (select). Giá đổi thì báo khách, bắt xác nhận lại với giá mới.
        try {
            $chk = tvn_tp_check($full);
        } catch (TVN_Tripota_Error $e) {
            $d['flash'] = tvn_tp_public_message($e);
            tvn_draft_save($d);
            wp_safe_redirect(tvn_step_url($d, 'kiem-tra'));
            exit;
        }
        if ($chk['net'] !== (int) $full['net']) {
            $old_total = $full['total'];
            $full['net'] = $chk['net'];
            $full = tvn_apply_fee($full, tvn_fee_rules());
            set_transient('tvn_offer_' . $full['id'], $full, 30 * MINUTE_IN_SECONDS);
            $d['offer'] = tvn_offer_public($full);
            $d['flash'] = 'price:' . $old_total;
            tvn_draft_save($d);
            wp_safe_redirect(tvn_step_url($d, 'kiem-tra'));
            exit;
        }
        $order = tvn_create_hold_order($full, ['name' => $d['contact']['name'], 'email' => $d['contact']['email'], 'phone' => $d['contact']['phone']], $d['pax']);
        if (is_wp_error($order)) {
            $d['flash'] = $order->get_error_message();
            tvn_draft_save($d);
            wp_safe_redirect(tvn_step_url($d, 'kiem-tra'));
            exit;
        }
        $order->update_meta_data('_tvn_terms_accepted', time());
        if (!empty($d['contact']['invoice'])) $order->update_meta_data('_tvn_invoice', $d['contact']['invoice']);
        $order->save();
        WC()->mailer()->customer_invoice($order);
        $d['order'] = $order->get_id();
        $d['unlocked'] = 4;
    }
    $d['flash'] = '';
    tvn_draft_save($d);
    wp_safe_redirect(tvn_step_url($d, $slugs[$step + 1]));
    exit;
});

/** Thanh bước. $current: bước đang xem; $unlocked: bước xa nhất được vào; $d: bản nháp (null ở trang kết quả). */
function tvn_steps_nav($current, $unlocked, $d) {
    $h = '<nav class="tvn-steps" aria-label="Các bước đặt vé"><ol>';
    $i = 0;
    $locked = $d && $d['order'];
    foreach (TVN_STEPS as $slug => $label) {
        $done = $i < $current || ($i === 4 && $locked) || ($i < $unlocked && $i !== $current);
        $mark = $done && $i !== $current ? '✓' : (string) ($i + 1);
        $inner = '<span class="tvn-step-no" aria-hidden="true">' . $mark . '</span><span>' . esc_html($label) . '</span>';
        $attrs = ' class="tvn-step' . ($done ? ' is-done' : '') . ($i === $current ? ' is-current' : '') . '"';
        if ($i === $current) {
            $h .= "<li$attrs aria-current=\"step\"><span class=\"tvn-step-in\">$inner</span></li>";
        } elseif ($d && !$locked && $i <= $unlocked) {
            $url = $i === 0 ? tvn_offer_search_url($d['offer']) : tvn_step_url($d, $slug);
            $confirm = $i === 0 ? ' data-tvn-discard' : '';
            $h .= "<li$attrs><a class=\"tvn-step-in\" href=\"" . esc_url($url) . "\"$confirm>$inner</a></li>";
        } else {
            $h .= "<li$attrs><span class=\"tvn-step-in\" aria-disabled=\"true\">$inner</span></li>";
        }
        $i++;
    }
    return $h . '</ol></nav>';
}

function tvn_mask_email($e) {
    [$u, $dom] = array_pad(explode('@', $e, 2), 2, '');
    return mb_substr($u, 0, 2) . str_repeat('•', max(1, min(6, mb_strlen($u) - 2))) . '@' . $dom;
}
function tvn_mask_phone($p) { return substr($p, 0, 3) . ' ••• ••• ' . substr($p, -3); }
function tvn_vi_date($ts) {
    $d = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
    return $d[(int) gmdate('w', $ts)] . ', ' . gmdate('d/m/Y', $ts);
}
function tvn_hm($minutes) { return intdiv($minutes, 60) . 'g' . sprintf('%02d', $minutes % 60); }

function tvn_field_err($errors, $id) {
    return isset($errors[$id]) ? '<span class="tvn-field-error" id="' . esc_attr($id) . '-loi">' . esc_html($errors[$id]) . '</span>' : '';
}
function tvn_inv($errors, $id) {
    return isset($errors[$id]) ? ' aria-invalid="true" aria-describedby="' . esc_attr($id) . '-loi"' : '';
}
function tvn_error_summary($errors, $labels) {
    if (!$errors) return '';
    $h = '<div class="tvn-error-summary" role="alert" tabindex="-1"><strong>Vui lòng sửa các trường được đánh dấu.</strong><ul>';
    foreach ($errors as $id => $msg) $h .= '<li><a href="#' . esc_attr($id) . '">' . esc_html(($labels[$id] ?? '') ? $labels[$id] . ': ' : '') . esc_html($msg) . '</a></li>';
    return $h . '</ul></div>';
}

/** Khối tóm tắt bên phải, lớn dần theo từng bước đã xác thực. */
function tvn_summary($d, $current) {
    $o = $d['offer']; $ap = tvn_airports(); $al = tvn_airlines();
    $edit = !$d['order'];
    ob_start(); ?>
    <aside class="tvn-summary" id="tvn-tom-tat" aria-labelledby="tvn-tom-tat-h">
        <h2 id="tvn-tom-tat-h">Tóm tắt đặt vé</h2>
        <section>
            <div class="tvn-summary-head"><h3>Chuyến bay</h3><?php if ($edit): ?><a href="<?php echo esc_url(tvn_offer_search_url($o)); ?>" data-tvn-discard>Đổi chuyến</a><?php endif; ?></div>
            <?php foreach ($o['legs'] as $k => $leg): ?>
                <div class="tvn-summary-leg">
                    <span class="tvn-muted"><?php echo count($o['legs']) > 1 ? ($k ? 'Chiều về' : 'Chiều đi') . ' · ' : ''; ?><?php echo esc_html(tvn_vi_date(strtotime($leg['start']))); ?></span>
                    <strong><?php echo esc_html(substr($leg['start'], 11, 5) . ' ' . $leg['from'] . ' → ' . substr($leg['end'], 11, 5) . ' ' . $leg['to']); ?></strong>
                    <span><?php echo esc_html(($al[$leg['carrier']] ?? $leg['carrier']) . ' · ' . $leg['flight'] . ' · ' . tvn_hm($leg['duration']) . ' · ' . (empty($leg['stops']) ? 'bay thẳng' : (int) $leg['stops'] . ' điểm dừng')); ?></span>
                    <span class="tvn-muted"><?php echo esc_html(tvn_cabin_label($leg['class'])); ?> · xách tay <?php echo esc_html($leg['hand']); ?> · <?php echo $leg['checked'] ? 'ký gửi ' . esc_html($leg['checked']) : 'không ký gửi'; ?> · <?php echo $leg['no_refund'] ? 'không hoàn' : 'hoàn có phí'; ?></span>
                </div>
            <?php endforeach; ?>
        </section>
        <?php if ($d['pax'] && $current !== 1): ?>
            <section>
                <div class="tvn-summary-head"><h3>Hành khách</h3><?php if ($edit): ?><a href="<?php echo esc_url(tvn_step_url($d, 'hanh-khach')); ?>" aria-label="Sửa hành khách">Sửa</a><?php endif; ?></div>
                <ol class="tvn-summary-pax"><?php foreach ($d['pax'] as $p): ?><li><strong><?php echo esc_html($p['name']); ?></strong> <span class="tvn-muted"><?php echo esc_html(TVN_PAX_LABEL[$p['type']]); ?></span></li><?php endforeach; ?></ol>
            </section>
        <?php endif; ?>
        <?php if ($d['contact'] && $d['unlocked'] >= 3 && $current !== 2): ?>
            <section>
                <div class="tvn-summary-head"><h3>Liên hệ</h3><?php if ($edit): ?><a href="<?php echo esc_url(tvn_step_url($d, 'lien-he')); ?>" aria-label="Sửa liên hệ">Sửa</a><?php endif; ?></div>
                <p class="tvn-summary-contact"><strong><?php echo esc_html($d['contact']['name']); ?></strong><span><?php echo esc_html(tvn_mask_email($d['contact']['email'])); ?></span><span><?php echo esc_html(tvn_mask_phone($d['contact']['phone'])); ?></span></p>
            </section>
        <?php endif; ?>
        <section class="tvn-summary-price">
            <?php foreach (['adt', 'chd', 'inf'] as $t): if (!$o['pax'][$t]) continue; ?>
                <div class="tvn-line"><span><?php echo esc_html(TVN_PAX_LABEL[$t]); ?> × <?php echo (int) $o['pax'][$t]; ?></span><span><?php echo esc_html(tvn_money($o['price_' . $t] * $o['pax'][$t])); ?></span></div>
            <?php endforeach; ?>
            <?php if ($o['service_fee']): ?><div class="tvn-line"><span>Phí dịch vụ</span><span><?php echo esc_html(tvn_money($o['service_fee'])); ?></span></div><?php endif; ?>
            <div class="tvn-total"><span>Tổng cộng</span><strong><?php echo esc_html(tvn_money($o['total'])); ?></strong></div>
            <p class="tvn-muted tvn-small"><?php echo $d['order'] ? 'Giá đã chốt theo đơn giữ chỗ.' : 'Giá có thể thay đổi cho đến khi giữ chỗ thành công.'; ?><?php echo ($o['mode'] ?? 'mock') === 'mock' ? ' Dữ liệu mẫu.' : ''; ?></p>
        </section>
    </aside>
    <?php return ob_get_clean();
}

/** [tvn_book]: trang đặt vé 5 bước. */
add_shortcode('tvn_book', function () {
    $d = tvn_draft_get($_REQUEST['dh'] ?? '');
    if (!$d) {
        return '<div class="tvn-book"><p class="tvn-error">Phiên đặt vé đã hết hạn hoặc lựa chọn không còn. <a href="' . esc_url(tvn_page_url('tvn_page_search')) . '">Tìm lại chuyến bay</a>.</p></div>';
    }
    $slugs = array_keys(TVN_STEPS);
    $want = array_search(sanitize_key($_GET['buoc'] ?? ''), $slugs, true);
    $post_step = (int) ($_POST['tvn_step'] ?? 0);
    $current = $d['order'] ? 4 : ($post_step ?: ($want !== false && $want >= 1 && $want <= $d['unlocked'] ? $want : $d['unlocked']));
    $errors = $GLOBALS['tvn_flow']['errors'];
    $posted = $GLOBALS['tvn_flow']['posted'];
    $o = $d['offer']; $ap = tvn_airports();
    $first = $o['legs'][0];
    $trip = (count($o['legs']) > 1 ? 'Khứ hồi' : 'Một chiều') . ' · ' . ($o['pax']['adt'] + $o['pax']['chd'] + $o['pax']['inf']) . ' khách';
    $nonce = wp_nonce_field('tvn_flow_' . $d['id'], 'tvn_nonce', false, false) . '<input type="hidden" name="dh" value="' . esc_attr($d['id']) . '">';
    $back = function ($to) use ($d) {
        return '<a class="tvn-btn tvn-btn-secondary" href="' . esc_url($to === 0 ? tvn_offer_search_url($d['offer']) : tvn_step_url($d, array_keys(TVN_STEPS)[$to])) . '"' . ($to === 0 ? ' data-tvn-discard' : '') . '>Quay lại</a>';
    };
    ob_start(); ?>
    <div class="tvn-book tvn-checkout">
        <section class="tvn-journey">
            <div>
                <h1 class="tvn-journey-route"><?php echo esc_html(($ap[$first['from']][0] ?? $first['from']) . ' → ' . ($ap[$first['to']][0] ?? $first['to'])); ?></h1>
                <p class="tvn-muted"><?php echo esc_html(tvn_vi_date(strtotime($first['start'])) . ' · ' . $trip); ?></p>
            </div>
            <?php if (!$d['order']): ?><a class="tvn-btn tvn-btn-secondary" href="<?php echo esc_url(tvn_offer_search_url($o)); ?>" data-tvn-discard>Đổi chuyến</a><?php endif; ?>
        </section>
        <?php echo tvn_steps_nav($current, $d['unlocked'], $d); ?>
        <div class="tvn-checkout-grid">
            <div class="tvn-checkout-main">
            <?php if ($current === 1):
                $values = $posted ?: ($d['pax'] ?: []);
                $labels = [];
                $intl = !tvn_offer_domestic($o);
                foreach (tvn_pax_slots($o) as $i => $s) { $labels["pax-$i-ho"] = $s['label'] . ' · Họ'; $labels["pax-$i-ten"] = $s['label'] . ' · Tên đệm và tên'; $labels["pax-$i-ns"] = $s['label'] . ' · Ngày sinh'; $labels["pax-$i-gt"] = $s['label'] . ' · Giới tính'; $labels["pax-$i-hc"] = $s['label'] . ' · Số hộ chiếu'; $labels["pax-$i-qt"] = $s['label'] . ' · Quốc tịch'; $labels["pax-$i-hhc"] = $s['label'] . ' · Hạn hộ chiếu'; } ?>
                <h2 class="tvn-step-title" tabindex="-1">Thông tin hành khách</h2>
                <p class="tvn-muted">Nhập họ tên không dấu, đúng như trên CCCD hoặc hộ chiếu. Tên sai có thể không được lên máy bay.</p>
                <?php echo tvn_error_summary($errors, $labels); ?>
                <form method="post" class="tvn-form" novalidate>
                    <?php echo $nonce; ?><input type="hidden" name="tvn_step" value="1">
                    <?php foreach (tvn_pax_slots($o) as $i => $s): $v = $values[$i] ?? []; ?>
                        <fieldset class="tvn-card">
                            <legend><?php echo esc_html($s['label']); ?><?php if ($s['type'] === 'inf'): ?> <span class="tvn-muted">(đi cùng người lớn <?php echo (int) substr($s['label'], -1); ?>)</span><?php endif; ?></legend>
                            <div class="tvn-grid3">
                                <label for="pax-<?php echo $i; ?>-ho">Họ<input id="pax-<?php echo $i; ?>-ho" name="pax[<?php echo $i; ?>][ho]" value="<?php echo esc_attr($v['ho'] ?? ''); ?>" maxlength="30" autocomplete="off" placeholder="NGUYEN" required<?php echo tvn_inv($errors, "pax-$i-ho"); ?>><?php echo tvn_field_err($errors, "pax-$i-ho"); ?></label>
                                <label for="pax-<?php echo $i; ?>-ten">Tên đệm và tên<input id="pax-<?php echo $i; ?>-ten" name="pax[<?php echo $i; ?>][ten]" value="<?php echo esc_attr($v['ten'] ?? ''); ?>" maxlength="40" autocomplete="off" placeholder="VAN AN" required<?php echo tvn_inv($errors, "pax-$i-ten"); ?>><?php echo tvn_field_err($errors, "pax-$i-ten"); ?></label>
                                <label for="pax-<?php echo $i; ?>-ns">Ngày sinh<input id="pax-<?php echo $i; ?>-ns" type="date" name="pax[<?php echo $i; ?>][ns]" value="<?php echo esc_attr($v['ns'] ?? ''); ?>" min="1900-01-01" max="<?php echo esc_attr(substr($first['start'], 0, 10)); ?>" required<?php echo tvn_inv($errors, "pax-$i-ns"); ?>><?php echo tvn_field_err($errors, "pax-$i-ns"); ?></label>
                                <label for="pax-<?php echo $i; ?>-gt">Giới tính<select id="pax-<?php echo $i; ?>-gt" name="pax[<?php echo $i; ?>][gt]" required<?php echo tvn_inv($errors, "pax-$i-gt"); ?>><option value="">Chọn</option><option value="M"<?php selected($v['gt'] ?? '', 'M'); ?>>Nam</option><option value="F"<?php selected($v['gt'] ?? '', 'F'); ?>>Nữ</option></select><?php echo tvn_field_err($errors, "pax-$i-gt"); ?></label>
                                <?php if ($intl): ?>
                                <label for="pax-<?php echo $i; ?>-hc">Số hộ chiếu<input id="pax-<?php echo $i; ?>-hc" name="pax[<?php echo $i; ?>][hc]" value="<?php echo esc_attr($v['hc'] ?? ''); ?>" maxlength="12" autocomplete="off" required<?php echo tvn_inv($errors, "pax-$i-hc"); ?>><?php echo tvn_field_err($errors, "pax-$i-hc"); ?></label>
                                <label for="pax-<?php echo $i; ?>-qt">Quốc tịch<input id="pax-<?php echo $i; ?>-qt" name="pax[<?php echo $i; ?>][qt]" value="<?php echo esc_attr($v['qt'] ?? 'VNM'); ?>" maxlength="3" autocomplete="off" required<?php echo tvn_inv($errors, "pax-$i-qt"); ?>><?php echo tvn_field_err($errors, "pax-$i-qt"); ?></label>
                                <label for="pax-<?php echo $i; ?>-hhc">Hạn hộ chiếu<input id="pax-<?php echo $i; ?>-hhc" type="date" name="pax[<?php echo $i; ?>][hhc]" value="<?php echo esc_attr($v['hhc'] ?? ''); ?>" required<?php echo tvn_inv($errors, "pax-$i-hhc"); ?>><?php echo tvn_field_err($errors, "pax-$i-hhc"); ?></label>
                                <?php endif; ?>
                            </div>
                        </fieldset>
                    <?php endforeach; ?>
                    <div class="tvn-actions"><?php echo $back(0); ?><button type="submit">Tiếp tục</button></div>
                </form>
            <?php elseif ($current === 2):
                $c = $posted ?: ($d['contact'] ?: ['name' => '', 'country' => 'VN', 'phone_in' => '', 'email' => '']);
                $p1 = $d['pax'][0]['name'] ?? '';
                $labels = ['contact-ht' => 'Họ và tên', 'contact-qg' => 'Mã quốc gia', 'contact-dt' => 'Số điện thoại', 'contact-em' => 'Email', 'contact-mst' => 'Mã số thuế', 'contact-cty' => 'Tên đơn vị', 'contact-dc' => 'Địa chỉ đơn vị', 'contact-hdem' => 'Email nhận hóa đơn'];
                $inv = $c['invoice'] ?? null; ?>
                <h2 class="tvn-step-title" tabindex="-1">Thông tin liên hệ</h2>
                <p class="tvn-muted">Mã đặt chỗ, hạn thanh toán và vé điện tử sẽ gửi tới email này.</p>
                <?php echo tvn_error_summary($errors, $labels); ?>
                <form method="post" class="tvn-form" novalidate>
                    <?php echo $nonce; ?><input type="hidden" name="tvn_step" value="2">
                    <div class="tvn-card">
                        <?php if ($p1): ?><div><button type="button" class="tvn-btn-secondary tvn-btn-sm" data-tvn-fill="contact-ht" data-value="<?php echo esc_attr($p1); ?>">Dùng tên hành khách thứ nhất</button></div><?php endif; ?>
                        <label for="contact-ht">Họ và tên người liên hệ<input id="contact-ht" name="lh[ht]" value="<?php echo esc_attr($c['name']); ?>" maxlength="80" autocomplete="name" required<?php echo tvn_inv($errors, 'contact-ht'); ?>><?php echo tvn_field_err($errors, 'contact-ht'); ?></label>
                        <div class="tvn-grid-phone">
                            <label for="contact-qg">Mã quốc gia<select id="contact-qg" name="lh[qg]"<?php echo tvn_inv($errors, 'contact-qg'); ?>>
                                <?php foreach (tvn_phone_countries() as $cc => [$cn, $code]): ?><option value="<?php echo esc_attr($cc); ?>"<?php selected($c['country'], $cc); ?>><?php echo esc_html("$cn (+$code)"); ?></option><?php endforeach; ?>
                            </select><?php echo tvn_field_err($errors, 'contact-qg'); ?></label>
                            <label for="contact-dt">Số điện thoại<input id="contact-dt" type="tel" inputmode="tel" name="lh[dt]" value="<?php echo esc_attr($c['phone_in']); ?>" maxlength="20" autocomplete="tel-national" required<?php echo tvn_inv($errors, 'contact-dt'); ?>><small class="tvn-muted">Ví dụ 0912 345 678, hoặc số quốc tế có dấu +.</small><?php echo tvn_field_err($errors, 'contact-dt'); ?></label>
                        </div>
                        <label for="contact-em">Email<input id="contact-em" type="email" inputmode="email" name="lh[em]" value="<?php echo esc_attr($c['email']); ?>" maxlength="254" autocomplete="email" required<?php echo tvn_inv($errors, 'contact-em'); ?>><?php echo tvn_field_err($errors, 'contact-em'); ?></label>
                    </div>
                    <details class="tvn-card"<?php echo $inv || array_intersect_key($errors, array_flip(['contact-mst', 'contact-cty', 'contact-dc', 'contact-hdem'])) ? ' open' : ''; ?>>
                        <summary>Xuất hóa đơn công ty (tùy chọn)</summary>
                        <label class="tvn-check"><input type="checkbox" name="lh[hd]" value="1"<?php checked((bool) $inv); ?>> <span>Tôi cần hóa đơn điện tử cho đơn vị</span></label>
                        <label for="contact-mst">Mã số thuế<input id="contact-mst" name="lh[mst]" value="<?php echo esc_attr($inv['mst'] ?? ''); ?>" maxlength="14" inputmode="numeric"<?php echo tvn_inv($errors, 'contact-mst'); ?>><?php echo tvn_field_err($errors, 'contact-mst'); ?></label>
                        <label for="contact-cty">Tên đơn vị<input id="contact-cty" name="lh[cty]" value="<?php echo esc_attr($inv['ten'] ?? ''); ?>" maxlength="200"<?php echo tvn_inv($errors, 'contact-cty'); ?>><?php echo tvn_field_err($errors, 'contact-cty'); ?></label>
                        <label for="contact-dc">Địa chỉ<input id="contact-dc" name="lh[dc]" value="<?php echo esc_attr($inv['dc'] ?? ''); ?>" maxlength="300"<?php echo tvn_inv($errors, 'contact-dc'); ?>><?php echo tvn_field_err($errors, 'contact-dc'); ?></label>
                        <label for="contact-hdem">Email nhận hóa đơn (nếu khác)<input id="contact-hdem" type="email" name="lh[hdem]" value="<?php echo esc_attr($inv['em'] ?? ''); ?>" maxlength="254"<?php echo tvn_inv($errors, 'contact-hdem'); ?>><?php echo tvn_field_err($errors, 'contact-hdem'); ?></label>
                    </details>
                    <div class="tvn-actions"><?php echo $back(1); ?><button type="submit">Tiếp tục</button></div>
                </form>
            <?php elseif ($current === 3):
                $flash = $d['flash']; $cn = tvn_phone_countries()[$d['contact']['country']][0] ?? ''; ?>
                <h2 class="tvn-step-title" tabindex="-1">Kiểm tra thông tin đặt vé</h2>
                <p class="tvn-muted">Kiểm tra kỹ trước khi giữ chỗ. Sau khi giữ chỗ, tên hành khách không sửa được.</p>
                <?php if ($flash === 'stale'): ?>
                    <div class="tvn-alert" role="alert"><p>Giá vé đã thay đổi hoặc lựa chọn không còn. Vui lòng tìm lại chuyến bay.</p><a class="tvn-btn tvn-btn-secondary" href="<?php echo esc_url(tvn_offer_search_url($o)); ?>">Tìm lại chuyến bay</a></div>
                <?php elseif (str_starts_with((string) $flash, 'price:')): ?>
                    <div class="tvn-alert" role="alert"><p>Hãng vừa cập nhật giá: từ <?php echo esc_html(tvn_money((int) substr($flash, 6))); ?> thành <strong><?php echo esc_html(tvn_money($o['total'])); ?></strong>. Vui lòng xem lại và xác nhận để giữ chỗ với giá mới.</p></div>
                <?php elseif ($flash): ?>
                    <div class="tvn-alert" role="alert"><p><?php echo esc_html($flash); ?></p><a class="tvn-btn tvn-btn-secondary" href="<?php echo esc_url(tvn_offer_search_url($o)); ?>">Chọn chuyến khác</a></div>
                <?php endif; ?>
                <div class="tvn-card">
                    <div class="tvn-summary-head"><h3>Hành trình</h3><a href="<?php echo esc_url(tvn_offer_search_url($o)); ?>" data-tvn-discard>Đổi chuyến</a></div>
                    <?php foreach ($o['legs'] as $leg): ?><p><?php echo esc_html(tvn_leg_label($leg) . ' · ' . tvn_cabin_label($leg['class'])); ?></p><?php endforeach; ?>
                </div>
                <div class="tvn-card">
                    <div class="tvn-summary-head"><h3>Hành khách (<?php echo count($d['pax']); ?>)</h3><a href="<?php echo esc_url(tvn_step_url($d, 'hanh-khach')); ?>">Sửa hành khách</a></div>
                    <table class="tvn-table"><thead><tr><th>Họ</th><th>Tên đệm và tên</th><th>Ngày sinh</th><th>Giới tính</th><th>Loại</th></tr></thead><tbody>
                    <?php foreach ($d['pax'] as $p): ?><tr><td><?php echo esc_html($p['ho']); ?></td><td><?php echo esc_html($p['ten']); ?></td><td><?php echo esc_html(date('d/m/Y', strtotime($p['ns']))); ?></td><td><?php echo esc_html(($p['gt'] ?? '') === 'F' ? 'Nữ' : 'Nam'); ?></td><td><?php echo esc_html(TVN_PAX_LABEL[$p['type']]); ?><?php echo !empty($p['hc']) ? esc_html(' · HC ' . $p['hc'] . ' (' . $p['qt'] . ', hạn ' . date('d/m/Y', strtotime($p['hhc'])) . ')') : ''; ?></td></tr><?php endforeach; ?>
                    </tbody></table>
                </div>
                <div class="tvn-card">
                    <div class="tvn-summary-head"><h3>Liên hệ</h3><a href="<?php echo esc_url(tvn_step_url($d, 'lien-he')); ?>">Sửa liên hệ</a></div>
                    <dl class="tvn-dl"><div><dt>Họ và tên</dt><dd><?php echo esc_html($d['contact']['name']); ?></dd></div><div><dt>Điện thoại</dt><dd><?php echo esc_html($d['contact']['phone'] . ' (' . $cn . ')'); ?></dd></div><div><dt>Email</dt><dd><?php echo esc_html($d['contact']['email']); ?></dd></div></dl>
                    <?php if (!empty($d['contact']['invoice'])): $iv = $d['contact']['invoice']; ?><p class="tvn-muted">Hóa đơn công ty: <?php echo esc_html($iv['ten'] . ' · MST ' . $iv['mst'] . ' · ' . $iv['dc']); ?></p><?php endif; ?>
                </div>
                <?php echo tvn_error_summary($errors, ['tvn-ack' => 'Xác nhận']); ?>
                <form method="post" class="tvn-form tvn-review-form">
                    <?php echo $nonce; ?><input type="hidden" name="tvn_step" value="3">
                    <div class="tvn-total tvn-total-lg"><span>Tổng thanh toán</span><strong><?php echo esc_html(tvn_money($o['total'])); ?></strong></div>
                    <label class="tvn-check" for="tvn-ack"><input type="checkbox" id="tvn-ack" name="tvn_ack" value="1" required> <span>Tôi đã kiểm tra hành trình, thông tin hành khách và liên hệ, đồng ý <?php $terms = get_page_by_path('dieu-kien-ve'); echo $terms ? '<a href="' . esc_url(get_permalink($terms)) . '" target="_blank">điều kiện vé</a>' : 'điều kiện vé'; ?> và chính sách đổi/hoàn.</span></label>
                    <div class="tvn-actions"><?php echo $back(2); ?><button type="submit" data-tvn-busy="Đang giữ chỗ…">Giữ chỗ</button></div>
                    <p class="tvn-muted tvn-small">Giữ chỗ chưa thu tiền. Bạn thanh toán ở bước tiếp theo trước hạn giữ chỗ.</p>
                </form>
            <?php else:
                $order = wc_get_order($d['order']);
                if (!$order): ?><p class="tvn-error">Không tìm thấy đơn.</p><?php else:
                $pending = $order->has_status('pending') && !tvn_hold_expired($order); ?>
                <h2 class="tvn-step-title" tabindex="-1">Xác nhận đặt chỗ</h2>
                <div class="tvn-card tvn-confirm">
                    <p class="tvn-badge <?php echo $pending ? '' : ($order->has_status(['processing', 'completed']) ? 'is-ok' : 'is-bad'); ?>"><?php
                        echo esc_html($pending ? 'Đã giữ chỗ, chờ thanh toán' : ($order->has_status('completed') ? 'Đã xuất vé' : ($order->has_status('processing') ? 'Đã thanh toán, đang xuất vé' : 'Giữ chỗ đã hết hạn hoặc bị hủy'))); ?></p>
                    <p class="tvn-muted">Mã đặt chỗ</p>
                    <p class="tvn-pnr"><?php echo esc_html($order->get_meta('_tvn_pnr')); ?></p>
                    <?php if ($pending): ?>
                        <?php $dl = tvn_pay_deadline($order); ?>
                        <div class="tvn-hold" data-tvn-deadline="<?php echo (int) $dl; ?>" role="timer" aria-live="off">
                            <?php echo tvn_icon('timer', 22); ?>
                            <div><span>Giữ chỗ còn</span><b data-left><?php echo esc_html(gmdate('H:i:s', max(0, $dl - time()))); ?></b></div>
                            <p>Thanh toán trước <strong><?php echo esc_html(wp_date('H:i, d/m/Y', $dl)); ?></strong>. Quá hạn, chỗ sẽ tự hủy.</p>
                        </div>
                        <script>(function(){var b=document.querySelector('[data-tvn-deadline]');if(!b)return;var end=+b.dataset.tvnDeadline*1000,o=b.querySelector('[data-left]');function p(n){return(n<10?'0':'')+n}
                        function t(){var s=Math.max(0,Math.floor((end-Date.now())/1000));o.textContent=p(Math.floor(s/3600))+':'+p(Math.floor(s%3600/60))+':'+p(s%60);b.classList.toggle('is-low',s<1800);if(!s){b.classList.add('is-over');o.textContent='Đã hết hạn';return}setTimeout(t,1000)}t();})();</script>
                        <div class="tvn-total tvn-total-lg"><span>Cần thanh toán</span><strong><?php echo esc_html(tvn_money($order->get_total())); ?></strong></div>
                        <p><a class="tvn-btn" href="<?php echo esc_url($order->get_checkout_payment_url()); ?>">Thanh toán ngay</a></p>
                    <?php elseif ($order->has_status(['processing', 'completed'])): ?>
                        <p><a class="tvn-btn tvn-btn-secondary" href="<?php echo esc_url($order->get_checkout_order_received_url()); ?>">Xem vé</a></p>
                    <?php else: ?>
                        <p><a class="tvn-btn" href="<?php echo esc_url(tvn_offer_search_url($o)); ?>">Tìm lại chuyến bay</a></p>
                    <?php endif; ?>
                    <p class="tvn-muted">Đã gửi email xác nhận tới <?php echo esc_html(tvn_mask_email($order->get_billing_email())); ?>. Bạn có thể xem lại đơn ở <a href="<?php echo esc_url(tvn_page_url('tvn_page_lookup', ['pnr' => $order->get_meta('_tvn_pnr')])); ?>">Tra cứu đặt chỗ</a> bằng mã đặt chỗ và email.</p>
                </div>
            <?php endif; endif; ?>
            </div>
            <?php echo tvn_summary($d, $current); ?>
        </div>
        <div class="tvn-mobile-total"><span>Tổng <strong><?php echo esc_html(tvn_money($o['total'])); ?></strong></span><a href="#tvn-tom-tat">Xem tóm tắt</a></div>
    </div>
    <script>
    (function(){
      var root=document.querySelector('.tvn-checkout');if(!root)return;
      var dirty=<?php echo $d['unlocked'] > 1 && !$d['order'] ? 'true' : 'false'; ?>;
      root.addEventListener('click',function(e){
        var a=e.target.closest('[data-tvn-discard]');
        if(a&&dirty&&!confirm('Đổi chuyến sẽ xóa thông tin đặt vé đã nhập. Bạn có muốn tiếp tục?'))e.preventDefault();
        var f=e.target.closest('[data-tvn-fill]');
        if(f){var i=document.getElementById(f.dataset.tvnFill);i.value=f.dataset.value;i.focus();}
      });
      root.addEventListener('submit',function(e){var b=e.target.querySelector('[data-tvn-busy]');if(b){b.disabled=true;b.textContent=b.dataset.tvnBusy;}});
      var s=root.querySelector('.tvn-error-summary');if(s){s.focus();}
      else if(location.search.indexOf('buoc=')>-1){var h=root.querySelector('.tvn-step-title');if(h){root.scrollIntoView({block:'start'});h.focus({preventScroll:true});}}
    })();
    </script>
    <?php return ob_get_clean();
});
