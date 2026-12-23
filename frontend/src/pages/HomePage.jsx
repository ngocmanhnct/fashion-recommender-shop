import { Link } from 'react-router';
import FeaturedProducts from '../components/FeaturedProducts';
import HomeHero from '../components/HomeHero';
import Icon from '../components/Icon';
import OffersBanner from '../components/OffersBanner';
import PersonalRecommendations from '../components/PersonalRecommendations';
import ProductImage from '../components/ProductImage';
import Reveal from '../components/Reveal';
import ReviewReminder from '../components/ReviewReminder';
import { useApiData } from '../hooks/useApiData';
import { getCategories } from '../services/catalogApi';
import { groupCategories, groupCategoryId } from '../services/categoryGroups';
import { formatPrice } from '../services/format';
import { groupPhotoUrls } from '../services/groupPhotos';
import { joinIds, productsPath } from '../services/productQuery';
import { FREE_SHIPPING_FROM, SHIPPING_FEE } from '../services/shipping';

/** Đường dẫn danh sách lọc theo tên danh mục; danh mục chưa tải hoặc không có thì bỏ lọc này. */
function pathByNames(categories, names, criteria = {}) {
  const ids = (categories ?? []).filter((c) => names.includes(c.name)).map((c) => c.id);
  return productsPath({ ...criteria, categoryId: joinIds(ids) });
}

/** Đường dẫn danh sách lọc theo các nhóm danh mục (mã nhóm ở categoryGroups.js). */
function pathByGroups(groups, keys, criteria = {}) {
  const ids = groups
    .filter((group) => keys.includes(group.key))
    .flatMap((group) => group.categories.map((category) => category.id));
  return productsPath({ ...criteria, categoryId: joinIds(ids) });
}

const AUTUMN = ['Áo khoác nam', 'Áo khoác nữ', 'Áo len, áo nỉ nam', 'Áo len, áo nỉ nữ'];

/**
 * Trang chủ: phần mở đầu, dải nhắc riêng của khách (mã được tặng, sản phẩm chờ đánh giá), nhóm danh
 * mục, khối "Gợi ý cho bạn" (US-13; chưa có gợi ý riêng thì gợi ý theo khảo sát, US-23), sản phẩm
 * nổi bật (BR-22), lời mời khảo sát và cam kết giao hàng, bộ sưu tập, cách gợi ý hoạt động.
 */
function HomePage() {
  const { data: categories } = useApiData('all', getCategories);
  const groups = groupCategories(categories);

  return (
    <div className="home">
      <HomeHero
        balosPath={pathByGroups(groups, ['balo'], { maxPrice: 500000 })}
        autumnPath={pathByNames(categories, AUTUMN)}
      />
      <OffersBanner />
      <ReviewReminder />
      <Reveal>
        <CategoryStrip groups={groups} />
      </Reveal>
      <Reveal>
        <PersonalRecommendations />
      </Reveal>
      <Reveal>
        <FeaturedProducts />
      </Reveal>
      <Reveal>
        <SurveyAndPerks />
      </Reveal>
      <Reveal>
        <Collections categories={categories} groups={groups} />
      </Reveal>
      <Reveal>
        <HowItWorks />
      </Reveal>
    </div>
  );
}

// Nhóm hiện ở hàng "Khám phá danh mục"; nhóm còn lại xem ở menu.
const STRIP_GROUPS = new Set(['ao', 'quan', 'vay', 'giay', 'tui', 'balo', 'phu-kien']);

/** Hàng thẻ nhóm danh mục, mỗi thẻ mở danh sách mọi sản phẩm của nhóm; chưa tải được thì ẩn. */
function CategoryStrip({ groups }) {
  const shown = groups.filter((group) => STRIP_GROUPS.has(group.key));
  if (shown.length === 0) return null;
  return (
    <section className="product-section">
      <div className="section-header">
        <h2>Khám phá danh mục</h2>
        <Link to="/products" className="section-more">
          Xem tất cả
          <Icon name="arrow" size={16} />
        </Link>
      </div>
      <ul className="category-strip">
        {shown.map((group, index) => (
          <li key={group.key}>
            <Link to={productsPath({ categoryId: groupCategoryId(group) })}>
              <ProductImage
                src={groupPhotoUrls(group.key)[0]}
                productId={index}
                categoryName={group.categories[0].name}
              />
              <span>{group.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PERKS = [
  { icon: 'truck', title: 'Giao toàn quốc', text: `Đồng giá ${formatPrice(SHIPPING_FEE)}` },
  { icon: 'gift', title: 'Miễn phí giao hàng', text: `Đơn từ ${formatPrice(FREE_SHIPPING_FROM)}` },
  { icon: 'card', title: 'Thanh toán linh hoạt', text: 'COD hoặc VNPay' },
];

/** Lời mời làm khảo sát (US-23) và 3 cam kết giao hàng, thanh toán. */
function SurveyAndPerks() {
  return (
    <section className="promo-row">
      <Link to="/survey" className="survey-banner">
        <span className="survey-banner-text">
          <span className="survey-banner-eyebrow">Dành riêng cho bạn</span>
          <strong>Tìm đúng gu của bạn</strong>
          <span>Trả lời vài câu để nhận gợi ý</span>
        </span>
        <GiftBox />
      </Link>
      <ul className="perks">
        {PERKS.map((perk) => (
          <li key={perk.title}>
            <span className="perk-icon">
              <Icon name={perk.icon} size={22} />
            </span>
            <strong>{perk.title}</strong>
            <span>{perk.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Hình hộp quà trắng thắt nơ be. */
function GiftBox() {
  return (
    <svg className="gift-box" viewBox="0 0 150 130" aria-hidden="true">
      <path className="gift-side" d="M22 58h106v62a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6V58Z" />
      <path className="gift-lid" d="M18 38h114a5 5 0 0 1 5 5v17H13V43a5 5 0 0 1 5-5Z" />
      <path className="gift-ribbon" d="M66 38h18v88H66z" />
      <path
        className="gift-bow"
        d="M75 38C62 10 34 4 30 18s22 22 45 20Zm0 0c13-28 41-34 45-20S98 40 75 38Z"
      />
      <path className="gift-knot" d="M67 28h16v13H67z" />
    </svg>
  );
}

const LOOKS = [
  {
    title: 'Phong cách nữ tính',
    image: 'nu',
    names: ['Áo khoác nữ', 'Chân váy nữ', 'Váy đầm nữ'],
  },
  {
    title: 'Phong cách nam tính',
    image: 'nam',
    names: ['Áo khoác nam', 'Áo sơ mi nam', 'Quần dài nam'],
  },
  { title: 'Phụ kiện thời trang', image: 'phu-kien', groups: ['tui', 'phu-kien'] },
];

/** Bộ sưu tập: chưa có dữ liệu riêng nên mỗi ô mở danh sách theo các danh mục tương ứng. */
function Collections({ categories, groups }) {
  return (
    <section className="product-section">
      <div className="section-header">
        <h2>Bộ sưu tập dành cho bạn</h2>
      </div>
      <div className="collections">
        <div className="collection-main">
          <img src="/anh-trang-chu/thu-dong.webp" alt="" loading="lazy" />
          <div className="collection-main-text">
            <h3>Thu Đông 2026</h3>
            <p>Thanh lịch & ấm áp hơn</p>
            <Link to={pathByNames(categories, AUTUMN)} className="btn collection-cta">
              Khám phá bộ sưu tập
              <Icon name="arrow" size={18} />
            </Link>
          </div>
        </div>
        {LOOKS.map((look) => (
          <Link
            key={look.title}
            className="collection-card"
            to={
              look.groups ? pathByGroups(groups, look.groups) : pathByNames(categories, look.names)
            }
          >
            <img src={`/anh-trang-chu/${look.image}.webp`} alt="" loading="lazy" />
            <span>{look.title}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  {
    title: 'Bạn xem, thêm vào giỏ, mua hàng',
    text: 'Mỗi thao tác khi đã đăng nhập được ghi lại cho riêng tài khoản của bạn.',
  },
  {
    title: 'Hệ thống tính lại gợi ý',
    text: 'Kết hợp sản phẩm tương tự, sản phẩm hay được mua cùng nhau và câu trả lời khảo sát.',
  },
  {
    title: 'Trang chủ đổi theo bạn',
    text: 'Trong vòng khoảng nửa phút, trang chủ hiện gợi ý mới kèm lý do được gợi ý.',
  },
];

/** Giải thích ngắn cách gợi ý hoạt động. */
function HowItWorks() {
  return (
    <section id="cach-goi-y" className="product-section how-it-works">
      <div className="section-header">
        <h2>Gợi ý hoạt động thế nào?</h2>
      </div>
      <ol className="steps">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <span className="step-number">{String(index + 1).padStart(2, '0')}</span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default HomePage;
