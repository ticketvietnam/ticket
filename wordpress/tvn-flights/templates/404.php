<?php
/** Trang 404 có nhận diện TicketVietnam: lời nhắn ngắn, ô tìm vé, chặng phổ biến. */
if (!defined('ABSPATH')) exit;
get_header(); ?>
<main id="main" class="tvn-404">
  <p class="tvn-404-code" aria-hidden="true">404</p>
  <h1>Không tìm thấy trang này</h1>
  <p>Đường dẫn có thể đã đổi hoặc không còn. Bạn có thể tìm chuyến bay ngay bên dưới, hoặc <a href="<?php echo esc_url(home_url('/')); ?>">về trang chủ</a>.</p>
  <?php echo tvn_search_form(['tu' => 'HAN', 'den' => 'SGN', 'di' => wp_date('Y-m-d', time() + 7 * DAY_IN_SECONDS), 've' => '', 'nl' => 1, 'te' => 0, 'eb' => 0]); ?>
  <h2>Chặng bay phổ biến</h2>
  <ul class="tvn-rlinks">
    <?php foreach (array_slice(tvn_routes(), 0, 12, true) as $s => [$f, $t]): ?>
      <li><a href="<?php echo esc_url(tvn_route_url($f, $t)); ?>"><?php echo esc_html(tvn_route_city($f) . ' đi ' . tvn_route_city($t)); ?></a></li>
    <?php endforeach; ?>
  </ul>
</main>
<?php get_footer();
