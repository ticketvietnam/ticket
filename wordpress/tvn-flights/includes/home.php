<?php
/**
 * [tvn_home]: trang chủ 7 khối (đầu trang và chân trang do ui.php dựng).
 * Hero + ô tìm vé máy bay, dải cam kết, giá chặng, điểm đến (bản đồ nạp khi bấm), 3 bước + câu hỏi thường gặp, liên kết chặng.
 * Không có khuyến mãi hay tính năng chưa có thật. Giá ghi rõ: một chiều, 1 người lớn, giờ cập nhật.
 */
if (!defined('ABSPATH')) exit;

function tvn_home_faq() {
    $lookup = esc_url(tvn_page_url('tvn_page_lookup'));
    return [
        ['Tôi có thể tìm vé khứ hồi không?', 'Có. Chọn "Khứ hồi" và thêm ngày về trong ô tìm để xem chuyến cả hai chiều.'],
        ['Giá hiển thị đã gồm những gì?', 'Giá trên trang kết quả là tổng tiền phải trả cho hành trình và số khách đã chọn. Hành lý, suất ăn và điều kiện đổi, hoàn tùy hãng và hạng giá; hãy xem điều kiện vé trước khi giữ chỗ.'],
        ['Giữ chỗ được bao lâu?', 'Thường vài giờ, tùy hãng và hạng vé. Hạn thanh toán ghi trên trang đặt chỗ và trong email xác nhận; quá hạn chưa thanh toán thì chỗ tự hủy.'],
        ['Khi nào tôi nhận được vé?', 'Sau khi thanh toán thành công, chúng tôi xuất vé và gửi vé điện tử qua email. Bạn cũng xem lại được ở trang Tra cứu đặt chỗ.'],
        ['Tôi có thể đổi ngày bay hoặc hoàn vé không?', 'Vào <a href="' . $lookup . '">Tra cứu đặt chỗ</a>, nhập mã đặt chỗ và email để gửi yêu cầu. Điều kiện và phí đổi, hoàn theo quy định của hãng và hạng giá.'],
    ];
}

function tvn_home_destinations() {
    return apply_filters('tvn_home_destinations', [
        ['DAD', 'HAN', 'Thành phố biển, cầu Rồng và bán đảo Sơn Trà'],
        ['PQC', 'SGN', 'Đảo ngọc với biển xanh và hoàng hôn'],
        ['CXR', 'HAN', 'Vịnh biển, đảo nhỏ và tắm bùn'],
        ['DLI', 'HAN', 'Cao nguyên mát lạnh quanh năm'],
        ['HAN', 'SGN', 'Phố cổ, hồ Gươm và ẩm thực Bắc'],
        ['SGN', 'HAN', 'Nhịp sống sôi động, ẩm thực đường phố'],
    ]);
}

/** Ảnh điểm đến: wp-content/uploads/tvn-dest-<mã>.jpg nếu chủ site đã tải lên (ảnh có bản quyền thương mại). */
function tvn_dest_image($code) {
    $up = wp_get_upload_dir();
    $file = '/tvn-dest-' . strtolower($code) . '.jpg';
    return file_exists($up['basedir'] . $file) ? $up['baseurl'] . $file : '';
}

add_shortcode('tvn_home', function () {
    $ap = tvn_airports();
    $q = ['tu' => 'HAN', 'den' => 'SGN', 'di' => wp_date('Y-m-d', time() + 7 * DAY_IN_SECONDS), 've' => '', 'nl' => 1, 'te' => 0, 'eb' => 0];
    $popular = [['HAN', 'SGN'], ['SGN', 'HAN'], ['HAN', 'DAD'], ['SGN', 'DAD'], ['HAN', 'PQC'], ['SGN', 'PQC'], ['HAN', 'CXR'], ['SGN', 'HPH']];
    $updated = 0;
    $faq = tvn_home_faq();
    ob_start(); ?>
<div class="tvn-home">
  <section class="tvn-hero2" aria-labelledby="tvn-hero-h">
    <div class="tvn-hero2-in">
      <h1 id="tvn-hero-h">Vé máy bay nội địa, giữ chỗ trước, thanh toán sau</h1>
      <p>So sánh chuyến bay các hãng, xem rõ giá và điều kiện vé, giữ chỗ rồi mới thanh toán.</p>
    </div>
  </section>
  <div class="tvn-hero2-search"><?php echo tvn_search_form($q); ?></div>

  <ul class="tvn-trust2" aria-label="Cam kết dịch vụ">
    <li><?php echo tvn_icon('search', 22); ?><div><b>So sánh nhiều hãng</b><span>Vietnam Airlines, Vietjet, Bamboo, Vietravel trong một lần tìm</span></div></li>
    <li><?php echo tvn_icon('timer', 22); ?><div><b>Giữ chỗ trước, trả sau</b><span>Có mã đặt chỗ ngay, thanh toán trong hạn giữ</span></div></li>
    <li><?php echo tvn_icon('shield-check', 22); ?><div><b>Giá và điều kiện rõ ràng</b><span>Xem hành lý, đổi, hoàn trước khi đặt</span></div></li>
    <li><?php echo tvn_icon('refresh-ccw', 22); ?><div><b>Đổi, hoàn trực tuyến</b><span>Gửi yêu cầu bằng mã đặt chỗ và email</span></div></li>
  </ul>

  <section class="tvn-sec" aria-labelledby="tvn-h-routes">
    <div class="tvn-sec-hd"><h2 id="tvn-h-routes">Giá vé chặng phổ biến</h2></div>
    <div class="tvn-rc">
      <?php foreach ($popular as [$f, $t]):
          $p = tvn_route_min_price($f, $t);
          if ($p) $updated = max($updated, $p['at']);
          $url = add_query_arg(['tu' => $f, 'den' => $t, 'di' => $p['date'] ?? $q['di'], 'nl' => 1, 'tim' => 1], tvn_page_url('tvn_page_search')); ?>
        <a class="tvn-rc-i" href="<?php echo esc_url($url); ?>">
          <span class="tvn-rc-od"><b><?php echo esc_html($ap[$f][0]); ?></b><?php echo tvn_icon('arrow-right', 16); ?><b><?php echo esc_html($ap[$t][0]); ?></b></span>
          <span class="tvn-rc-meta"><?php echo esc_html($f . ' – ' . $t); ?><?php if ($p): ?> · <?php echo esc_html(wp_date('d/m', strtotime($p['date']))); ?><?php endif; ?></span>
          <span class="tvn-rc-p"><?php echo $p ? 'từ <strong>' . esc_html(tvn_money($p['price'])) . '</strong>' : 'Xem giá'; ?></span>
        </a>
      <?php endforeach; ?>
    </div>
    <p class="tvn-note"><?php echo tvn_icon('info', 14); ?> Giá một chiều cho 1 người lớn, khởi hành sau 7 ngày<?php if ($updated): ?>, cập nhật lúc <?php echo esc_html(wp_date('H:i d/m', $updated)); ?><?php endif; ?>. Giá thay đổi theo chỗ trống; giá cuối cùng hiển thị khi chọn chuyến.</p>
  </section>

  <section class="tvn-sec" aria-labelledby="tvn-h-dest">
    <div class="tvn-sec-hd"><h2 id="tvn-h-dest">Điểm đến được yêu thích</h2>
      <button type="button" class="tvn-btn-ghost" data-tvn-mapbtn aria-controls="tvn-mapbox" aria-expanded="false"><?php echo tvn_icon('map', 18); ?> Xem trên bản đồ</button></div>
    <div id="tvn-mapbox" class="tvn-mapbox" hidden></div>
    <template id="tvn-map-tpl"><?php echo do_shortcode('[tvn_map origins="HAN,SGN,DAD" lazy="1"]'); ?></template>
    <div class="tvn-dc">
      <?php foreach (tvn_home_destinations() as $i => [$to, $from, $desc]):
          $p = tvn_route_min_price($from, $to);
          $img = tvn_dest_image($to);
          $url = add_query_arg(['tu' => $from, 'den' => $to, 'di' => $p['date'] ?? $q['di'], 'nl' => 1, 'tim' => 1], tvn_page_url('tvn_page_search')); ?>
        <a class="tvn-dc-i tvn-dc-<?php echo (int) $i % 6; ?>" href="<?php echo esc_url($url); ?>">
          <span class="tvn-dc-img"<?php if ($img): ?> style="background-image:url('<?php echo esc_url($img); ?>')"<?php endif; ?>><?php if (!$img): ?><span class="tvn-dc-code" aria-hidden="true"><?php echo esc_html($to); ?></span><?php endif; ?></span>
          <span class="tvn-dc-b">
            <b><?php echo esc_html(tvn_route_city($to)); ?></b>
            <span><?php echo esc_html($desc); ?></span>
            <span class="tvn-dc-p">Từ <?php echo esc_html($ap[$from][0]); ?><?php echo $p ? ' · từ <strong>' . esc_html(tvn_money($p['price'])) . '</strong>' : ''; ?></span>
          </span>
        </a>
      <?php endforeach; ?>
    </div>
  </section>

  <section class="tvn-sec tvn-how" aria-labelledby="tvn-h-how">
    <h2 id="tvn-h-how">Đặt vé trong 3 bước</h2>
    <ol class="tvn-steps3">
      <li><span class="tvn-steps3-n">1</span><?php echo tvn_icon('search', 22); ?><b>Tìm và chọn chuyến</b><span>Lọc theo hãng, giờ bay, sắp xếp theo giá.</span></li>
      <li><span class="tvn-steps3-n">2</span><?php echo tvn_icon('ticket', 22); ?><b>Điền thông tin, giữ chỗ</b><span>Nhận mã đặt chỗ và hạn thanh toán ngay.</span></li>
      <li><span class="tvn-steps3-n">3</span><?php echo tvn_icon('credit-card', 22); ?><b>Thanh toán, nhận vé</b><span>Vé điện tử gửi qua email sau khi xuất.</span></li>
    </ol>
  </section>

  <section class="tvn-sec" id="cau-hoi" aria-labelledby="tvn-h-faq">
    <h2 id="tvn-h-faq">Câu hỏi thường gặp</h2>
    <div class="tvn-faq2">
      <?php foreach ($faq as $i => [$qq, $a]): ?>
        <details<?php echo $i === 0 ? ' open' : ''; ?>><summary><?php echo esc_html($qq); ?><?php echo tvn_icon('chevron-down', 18); ?></summary><p><?php echo wp_kses_post($a); ?></p></details>
      <?php endforeach; ?>
    </div>
    <script type="application/ld+json"><?php echo wp_json_encode(['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(fn($x) => ['@type' => 'Question', 'name' => $x[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => wp_strip_all_tags($x[1])]], $faq)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG); ?></script>
  </section>

  <section class="tvn-sec" aria-labelledby="tvn-h-links">
    <h2 id="tvn-h-links">Vé máy bay các chặng nội địa</h2>
    <ul class="tvn-rlinks">
      <?php foreach (tvn_routes() as $slug => [$f, $t]): ?>
        <li><a href="<?php echo esc_url(tvn_route_url($f, $t)); ?>"><?php echo esc_html(tvn_route_city($f) . ' đi ' . tvn_route_city($t)); ?></a></li>
      <?php endforeach; ?>
    </ul>
  </section>
</div>
<script>(function(){var b=document.querySelector('[data-tvn-mapbtn]');if(!b)return;var box=document.getElementById('tvn-mapbox'),tpl=document.getElementById('tvn-map-tpl'),done=false;
function js(s){return new Promise(function(ok,no){var e=document.createElement('script');e.src=s;e.onload=ok;e.onerror=no;document.body.appendChild(e);});}
b.addEventListener('click',function(){var open=box.hidden;box.hidden=!open;b.setAttribute('aria-expanded',String(open));if(!open||done)return;done=true;
box.appendChild(tpl.content.cloneNode(true));var m=box.querySelector('[data-tvn-map]');var c=document.createElement('link');c.rel='stylesheet';c.href=m.dataset.css;document.head.appendChild(c);
js(m.dataset.lib).then(function(){return js(m.dataset.app);}).catch(function(){box.querySelector('.tvn-map-canvas').classList.add('is-fallback');});});})();</script>
<?php
    return ob_get_clean();
});

/** Trang chủ cũ (khối HTML có tvn-hero) đổi sang [tvn_home]; giữ bản cũ trong meta để khôi phục. */
add_action('tvn_ui_upgrade', function () {
    $id = (int) get_option('page_on_front');
    if (!$id) return;
    $post = get_post($id);
    if (!$post || strpos($post->post_content, 'tvn-hero') === false || strpos($post->post_content, '[tvn_home]') !== false) return;
    update_post_meta($id, '_tvn_home_old', wp_slash($post->post_content));
    wp_update_post(['ID' => $id, 'post_content' => "<!-- wp:shortcode -->\n[tvn_home]\n<!-- /wp:shortcode -->"]);
});
