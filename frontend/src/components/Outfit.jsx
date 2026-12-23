const ITEMS = ['ao', 'quan', 'tui', 'giay'];

/**
 * Bộ đồ 4 món xếp chồng nhẹ trên nền tím (ô mở đầu trang chủ): ảnh sản phẩm đã tách
 * nền (data/anh-trang-chu/build.py). Chỉ để trang trí.
 */
function Outfit({ className = '' }) {
  return (
    <div className={`hero-outfit ${className}`} aria-hidden="true">
      {ITEMS.map((name) => (
        <img
          key={name}
          src={`/anh-trang-chu/do-${name}.webp`}
          alt=""
          className={`outfit-${name}`}
        />
      ))}
      <svg className="hero-scribble" viewBox="0 0 90 60" fill="none" stroke="currentColor">
        <path d="M8 30 18 6M30 32 48 8M46 44l32-12" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export default Outfit;
