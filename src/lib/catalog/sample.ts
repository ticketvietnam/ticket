/**
 * Dữ liệu mẫu cho phân hệ du thuyền và tham quan (UX8, D9), trong lúc chưa có API hay dữ liệu nhập tay.
 * Tên sản phẩm là tên giả, giá là giá minh họa; không hiển thị cho khách.
 * Trường dữ liệu là bản nháp mô hình sẽ dùng khi dựng phân hệ thật, sửa thoải mái khi thiết kế xong.
 */

export type CruiseCabin = { name: string; guests: number; priceAdult: number; priceChild: number; left: number };

export type SampleCruise = {
  slug: string;
  name: string;
  area: "Hạ Long" | "Lan Hạ" | "Nha Trang";
  duration: string;
  departFrom: string;
  checkIn: string;
  stars: number;
  rating: number;
  reviews: number;
  highlights: string[];
  includes: string[];
  excludes: string[];
  cancelPolicy: string;
  cabins: CruiseCabin[];
  /** API: giá và chỗ lấy từ đối tác; manual: nhân viên nhập. */
  source: "api" | "manual";
};

export const SAMPLE_CRUISES: SampleCruise[] = [
  {
    slug: "ngoc-bich-ha-long-2n1d",
    name: "Du thuyền Ngọc Bích",
    area: "Hạ Long",
    duration: "2 ngày 1 đêm",
    departFrom: "Cảng tàu khách quốc tế Tuần Châu",
    checkIn: "11:45",
    stars: 5,
    rating: 9.2,
    reviews: 412,
    highlights: ["Hang Sửng Sốt", "Chèo kayak Hang Luồn", "Lớp nấu ăn trên boong", "Tập Thái Cực Quyền buổi sáng"],
    includes: ["Phòng ngủ 1 đêm", "4 bữa ăn", "Vé tham quan vịnh", "Kayak", "Hướng dẫn viên tiếng Việt, tiếng Anh"],
    excludes: ["Đồ uống", "Xe đưa đón Hà Nội (thêm 350.000 đ/khách/chiều)", "Spa"],
    cancelPolicy: "Hủy trước 7 ngày hoàn 100%, trước 3 ngày hoàn 50%, sau đó không hoàn.",
    cabins: [
      { name: "Deluxe cửa sổ", guests: 2, priceAdult: 3_290_000, priceChild: 1_650_000, left: 6 },
      { name: "Executive ban công", guests: 2, priceAdult: 3_990_000, priceChild: 2_000_000, left: 3 },
      { name: "Suite gia đình", guests: 4, priceAdult: 4_590_000, priceChild: 2_300_000, left: 1 },
    ],
    source: "api",
  },
  {
    slug: "hai-au-lan-ha-1-ngay",
    name: "Du thuyền Hải Âu",
    area: "Lan Hạ",
    duration: "1 ngày",
    departFrom: "Bến Gót, Cát Hải, Hải Phòng",
    checkIn: "08:15",
    stars: 4,
    rating: 8.7,
    reviews: 198,
    highlights: ["Làng chài Việt Hải", "Bãi Ba Trái Đào", "Tắm biển"],
    includes: ["Bữa trưa", "Vé tham quan", "Kayak hoặc chèo đò"],
    excludes: ["Đồ uống", "Xe đưa đón"],
    cancelPolicy: "Hủy trước 3 ngày hoàn 100%, sau đó không hoàn.",
    cabins: [{ name: "Ghế trong khoang (không phòng nghỉ)", guests: 1, priceAdult: 1_190_000, priceChild: 790_000, left: 24 }],
    source: "manual",
  },
  {
    slug: "san-ho-nha-trang-hoang-hon",
    name: "Du thuyền Hoàng Hôn San Hô",
    area: "Nha Trang",
    duration: "3 giờ (17:00–20:00)",
    departFrom: "Cảng du lịch Nha Trang",
    checkIn: "16:30",
    stars: 4,
    rating: 8.9,
    reviews: 87,
    highlights: ["Ngắm hoàng hôn vịnh Nha Trang", "Tiệc tối hải sản", "Nhạc sống"],
    includes: ["Bữa tối", "1 ly cocktail chào mừng"],
    excludes: ["Đồ uống khác", "Xe đưa đón"],
    cancelPolicy: "Hủy trước 24 giờ hoàn 100%. Biển động, hãng hủy: hoàn 100%.",
    cabins: [
      { name: "Ghế tầng trên", guests: 1, priceAdult: 890_000, priceChild: 590_000, left: 18 },
      { name: "Bàn VIP 4 người", guests: 4, priceAdult: 1_290_000, priceChild: 790_000, left: 0 },
    ],
    source: "manual",
  },
  {
    slug: "thien-ha-ha-long-3n2d",
    name: "Du thuyền Thiên Hà",
    area: "Hạ Long",
    duration: "3 ngày 2 đêm",
    departFrom: "Cảng tàu khách quốc tế Tuần Châu",
    checkIn: "12:00",
    stars: 5,
    rating: 9.5,
    reviews: 236,
    highlights: ["Vịnh Bái Tử Long", "Đảo Ti Tốp", "Câu mực đêm", "Bữa tối lãng mạn"],
    includes: ["Phòng ngủ 2 đêm", "7 bữa ăn", "Vé tham quan", "Kayak", "Xe đưa đón Hà Nội"],
    excludes: ["Đồ uống", "Spa"],
    cancelPolicy: "Hủy trước 14 ngày hoàn 100%, trước 7 ngày hoàn 50%, sau đó không hoàn.",
    cabins: [
      { name: "Junior Suite", guests: 2, priceAdult: 7_490_000, priceChild: 3_750_000, left: 4 },
      { name: "Owner Suite", guests: 2, priceAdult: 11_900_000, priceChild: 5_950_000, left: 1 },
    ],
    source: "api",
  },
];

export type AttractionTicket = { name: string; priceAdult: number; priceChild: number; note?: string };

export type SampleAttraction = {
  slug: string;
  name: string;
  city: string;
  category: "Công viên giải trí" | "Bảo tàng" | "Show diễn" | "Tham quan";
  openHours: string;
  validity: string;
  childPolicy: string;
  cancelPolicy: string;
  howToUse: string;
  rating: number;
  reviews: number;
  tickets: AttractionTicket[];
  /** Ngày cần chọn ngày tham quan (show diễn) hay vé mở trong thời hạn. */
  needsDate: boolean;
};

export const SAMPLE_ATTRACTIONS: SampleAttraction[] = [
  {
    slug: "cong-vien-may-ngan-da-nang",
    name: "Khu du lịch Mây Ngàn",
    city: "Đà Nẵng",
    category: "Công viên giải trí",
    openHours: "08:00–17:30 hằng ngày",
    validity: "Dùng trong ngày đã chọn",
    childPolicy: "Trẻ dưới 1 m miễn phí; 1 m–1,4 m mua vé trẻ em",
    cancelPolicy: "Không hoàn, được đổi ngày trước 24 giờ",
    howToUse: "Đưa mã QR trong email tại cổng soát vé",
    rating: 9.0,
    reviews: 1_532,
    tickets: [
      { name: "Vé vào cổng + cáp treo", priceAdult: 900_000, priceChild: 750_000 },
      { name: "Vé kèm buffet trưa", priceAdult: 1_250_000, priceChild: 1_000_000, note: "Buffet 11:00–14:00" },
    ],
    needsDate: true,
  },
  {
    slug: "bao-tang-di-san-ha-noi",
    name: "Bảo tàng Di sản Kinh Kỳ",
    city: "Hà Nội",
    category: "Bảo tàng",
    openHours: "08:30–17:00, nghỉ thứ Hai",
    validity: "Vé mở, dùng trong 30 ngày",
    childPolicy: "Trẻ dưới 6 tuổi miễn phí",
    cancelPolicy: "Hoàn 100% trước khi sử dụng",
    howToUse: "Đưa mã QR tại quầy",
    rating: 8.4,
    reviews: 312,
    tickets: [
      { name: "Vé tham quan", priceAdult: 120_000, priceChild: 60_000 },
      { name: "Vé kèm thuyết minh tự động", priceAdult: 180_000, priceChild: 90_000 },
    ],
    needsDate: false,
  },
  {
    slug: "show-anh-trang-hoi-an",
    name: "Show Ánh Trăng Phố Hội",
    city: "Hội An",
    category: "Show diễn",
    openHours: "Suất 18:00 và 20:00, nghỉ thứ Tư",
    validity: "Đúng suất đã chọn",
    childPolicy: "Trẻ dưới 1 m miễn phí, ngồi cùng ghế người lớn",
    cancelPolicy: "Hủy trước 48 giờ hoàn 80%",
    howToUse: "Đổi mã QR lấy vé giấy tại quầy trước giờ diễn 30 phút",
    rating: 9.3,
    reviews: 845,
    tickets: [
      { name: "Hạng Eco", priceAdult: 600_000, priceChild: 450_000 },
      { name: "Hạng VIP (hàng đầu)", priceAdult: 1_200_000, priceChild: 900_000 },
    ],
    needsDate: true,
  },
  {
    slug: "cap-treo-dao-ngoc-phu-quoc",
    name: "Cáp treo Đảo Ngọc",
    city: "Phú Quốc",
    category: "Tham quan",
    openHours: "09:00–17:00 hằng ngày",
    validity: "Dùng trong ngày đã chọn",
    childPolicy: "Trẻ dưới 1 m miễn phí",
    cancelPolicy: "Không hoàn; thời tiết xấu, nhà điều hành dừng cáp: hoàn 100%",
    howToUse: "Đưa mã QR tại ga cáp treo",
    rating: 8.8,
    reviews: 1_104,
    tickets: [{ name: "Vé khứ hồi cáp treo + công viên nước", priceAdult: 650_000, priceChild: 450_000 }],
    needsDate: true,
  },
  {
    slug: "vuon-hoa-da-lat",
    name: "Vườn hoa Sương Mai",
    city: "Đà Lạt",
    category: "Tham quan",
    openHours: "07:00–18:00 hằng ngày",
    validity: "Vé mở, dùng trong 60 ngày",
    childPolicy: "Trẻ dưới 1,2 m mua vé trẻ em",
    cancelPolicy: "Hoàn 100% trước khi sử dụng",
    howToUse: "Đưa mã QR tại cổng",
    rating: 8.1,
    reviews: 96,
    tickets: [{ name: "Vé vào cổng", priceAdult: 100_000, priceChild: 50_000 }],
    needsDate: false,
  },
];
