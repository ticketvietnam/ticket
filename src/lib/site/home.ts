/** Nội dung tĩnh của trang chủ. Câu hỏi thường gặp dùng chung cho phần hiển thị và JSON-LD FAQPage. */

export const TRUST_POINTS = [
  { title: "Giữ chỗ trước, trả sau", text: "Chỗ được giữ với hãng trong lúc bạn thanh toán." },
  { title: "Thanh toán an toàn", text: "Cổng VNPay hoặc chuyển khoản VietQR, xác nhận tự động." },
  { title: "Vé điện tử qua email", text: "Nhận vé ngay khi hãng xuất vé, tra cứu lại bất cứ lúc nào." },
  { title: "Hỗ trợ đổi, hoàn vé", text: "Gửi yêu cầu trực tuyến, theo điều kiện của hạng vé." },
] as const;

export const BOOKING_STEPS = [
  { title: "Tìm và chọn chuyến", text: "So giá các hãng, xem hành lý và điều kiện vé trước khi chọn." },
  { title: "Nhập thông tin, giữ chỗ", text: "Điền tên hành khách đúng giấy tờ tùy thân. Hệ thống giữ chỗ với hãng." },
  { title: "Thanh toán, nhận vé", text: "Thanh toán trong thời hạn giữ chỗ. Vé điện tử được gửi về email." },
] as const;

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Giữ chỗ trước là gì?",
    a: "Sau khi bạn nhập thông tin hành khách, ticketvietnam giữ chỗ với hãng bay trong thời hạn hãng cho phép. Bạn thanh toán trong thời hạn đó để vé được xuất. Quá hạn mà chưa thanh toán thì chỗ tự hủy, bạn không mất tiền.",
  },
  {
    q: "Tôi thanh toán bằng cách nào?",
    a: "Bạn thanh toán qua cổng VNPay (thẻ ATM nội địa, thẻ quốc tế, ví và ứng dụng ngân hàng hỗ trợ VNPay-QR) hoặc chuyển khoản bằng mã VietQR. Hệ thống tự xác nhận khi nhận được tiền.",
  },
  {
    q: "Khi nào tôi nhận được vé?",
    a: "Vé điện tử được gửi về email ngay khi hãng xuất vé sau khi bạn thanh toán. Bạn cũng xem lại vé ở mục Tra cứu đơn bằng mã đơn và email.",
  },
  {
    q: "Tôi muốn đổi hoặc hoàn vé thì làm thế nào?",
    a: "Mở đơn ở mục Tra cứu đơn và gửi yêu cầu đổi hoặc hoàn vé. Phí và khả năng đổi, hoàn tùy theo điều kiện hạng vé đã hiện khi bạn chọn chuyến.",
  },
  {
    q: "Có xuất hóa đơn điện tử không?",
    a: "Có. Sau khi thanh toán, bạn nhập thông tin xuất hóa đơn (cá nhân hoặc công ty) ở trang đơn hàng, mở từ email xác nhận hoặc mục Tra cứu đơn.",
  },
  {
    q: "Tên hành khách cần nhập thế nào?",
    a: "Nhập đúng họ và tên như trên căn cước công dân hoặc hộ chiếu, có dấu hay không dấu đều được. Không đổi được tên hành khách sau khi xuất vé.",
  },
];

export function faqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
