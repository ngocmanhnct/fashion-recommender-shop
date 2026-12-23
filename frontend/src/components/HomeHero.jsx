import { Link } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import Icon from './Icon';

const PHOTOS = '/anh-trang-chu';
// Bộ đồ xếp ở ô lớn: ảnh sản phẩm đã tách nền (data/anh-trang-chu/build.py).
const OUTFIT = ['ao', 'quan', 'tui', 'giay'];

/**
 * Phần mở đầu trang chủ: ô tím lớn (lời giới thiệu và 1 bộ đồ) cùng 2 ô nhỏ dẫn tới danh sách đã
 * lọc sẵn. balosPath, autumnPath: đường dẫn của 2 ô nhỏ.
 */
function HomeHero({ balosPath, autumnPath }) {
  const { user } = useAuth();
  return (
    <section className="home-hero">
      <div className="hero-main">
        <div className="hero-text">
          <p className="hero-tag">New collection</p>
          <h1>
            Mặc đẹp <br />
            mỗi ngày.
          </h1>
          <p className="hero-lead">
            Thời trang hiện đại, phong cách hơn, tự tin hơn cùng Fashion Shop.
          </p>
          <div className="hero-actions">
            <Link to="/products" className="btn btn-lg hero-cta">
              Khám phá ngay
              <Icon name="arrow" size={18} />
            </Link>
            {user?.role === 'ADMIN' && (
              <Link to="/admin" className="btn btn-lg hero-admin">
                Vào trang quản trị
              </Link>
            )}
          </div>
        </div>
        <div className="hero-outfit" aria-hidden="true">
          {OUTFIT.map((name) => (
            <img key={name} src={`${PHOTOS}/do-${name}.webp`} alt="" className={`outfit-${name}`} />
          ))}
          <svg className="hero-scribble" viewBox="0 0 90 60" fill="none" stroke="currentColor">
            <path d="M8 30 18 6M30 32 48 8M46 44l32-12" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        </div>
      </div>
      <HeroTile
        to={balosPath}
        className="hero-tile"
        eyebrow="Balo & vali"
        title="Dưới 500K"
        text="Gọn nhẹ mỗi ngày"
        image="do-balo"
      />
      <HeroTile
        to={autumnPath}
        className="hero-tile is-warm"
        eyebrow="Bộ sưu tập"
        title="Thu Đông"
        text="Ấm áp & thời thượng"
        image="do-vest"
      />
    </section>
  );
}

function HeroTile({ to, className, eyebrow, title, text, image }) {
  return (
    <Link to={to} className={className}>
      <span className="hero-tile-text">
        <span className="hero-tile-eyebrow">{eyebrow}</span>
        <strong>{title}</strong>
        <span>{text}</span>
      </span>
      <img src={`${PHOTOS}/${image}.webp`} alt="" />
      <span className="hero-tile-arrow" aria-hidden="true">
        <Icon name="arrow" size={18} />
      </span>
    </Link>
  );
}

export default HomeHero;
