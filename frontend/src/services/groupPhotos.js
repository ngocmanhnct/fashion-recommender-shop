// Ảnh đại diện cho các thẻ "Khám phá danh mục" ở trang chủ: mỗi nhóm 3 ảnh sản phẩm H&M thật (thư mục
// public/anh-hm/, xem data/hm/README.md), chọn tay trong các sản phẩm bán chạy của nhóm sao cho đủ
// màu và kiểu dáng (ảnh H&M phần lớn là đồ đen, 3 món đen cạnh nhau trông như 1 khối). Ảnh đầu là ảnh
// lớn. Đổi ảnh thì chọn mã sản phẩm (article_id 10 chữ số) có tệp trong public/anh-hm/.

const PHOTOS = {
  ao: ['0717490008', '0568601006', '0695632002'],
  quan: ['0448509014', '0519583013', '0706016001'],
  vay: ['0817353008', '0212629048', '0767799004'],
  'do-lot': ['0589599031', '0559630013', '0536139006'],
  giay: ['0736489003', '0553611001', '0619234001'],
  dep: ['0805308002', '0853931004', '0808666002'],
  tui: ['0761713001', '0451744018', '0853325001'],
  balo: ['0802373001', '0650643005', '0650458003'],
  'phu-kien': ['0783707047', '0556539003', '0673396002'],
};

/** Đường dẫn ảnh đại diện của 1 nhóm (mã nhóm ở categoryGroups.js); nhóm chưa chọn ảnh thì []. */
export function groupPhotoUrls(groupKey) {
  return (PHOTOS[groupKey] ?? []).map((id) => `/anh-hm/${id}.webp`);
}
