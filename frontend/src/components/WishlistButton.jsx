import { useWishlist, useWishlistToggle } from '../hooks/useWishlist';

/**
 * Nút "Yêu thích" ở trang chi tiết sản phẩm (US-14). Khách hàng bấm để thêm hoặc bỏ sản phẩm khỏi
 * danh sách yêu thích; khách chưa đăng nhập bấm thì sang trang đăng nhập, đăng nhập xong thì món
 * vừa bấm được lưu luôn; Quản trị viên không thấy nút.
 */
function WishlistButton({ productId }) {
  const { ids, loadError, reload } = useWishlist();
  const { visible, liked, disabled, error, toggle } = useWishlistToggle(productId);

  if (!visible) return null;

  return (
    <div className="wishlist-action">
      <button
        type="button"
        className={`btn btn-ghost wishlist-btn${liked ? ' is-liked' : ''}`}
        aria-pressed={liked}
        disabled={disabled}
        onClick={toggle}
      >
        <span aria-hidden="true">{liked ? '♥' : '♡'} </span>
        {liked ? 'Đã yêu thích' : 'Yêu thích'}
      </button>
      {error && (
        <p className="alert alert-error small" role="alert">
          {error}
        </p>
      )}
      {loadError && !ids && (
        <p className="muted small" role="alert">
          Chưa tải được danh sách yêu thích.{' '}
          <button type="button" className="btn-link" onClick={reload}>
            Thử lại
          </button>
        </p>
      )}
    </div>
  );
}

export default WishlistButton;
