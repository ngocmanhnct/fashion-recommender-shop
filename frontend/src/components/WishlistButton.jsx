import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { getErrorMessage } from '../services/errorMessage';
import { addToWishlist, getWishlistIds, removeFromWishlist } from '../services/wishlistApi';
import { rememberWish, takeWish } from '../services/pendingWish';

/**
 * Nút "Yêu thích" ở trang chi tiết sản phẩm (US-14). Khách hàng bấm để thêm hoặc bỏ sản phẩm khỏi
 * danh sách yêu thích; khách chưa đăng nhập bấm thì sang trang đăng nhập, quay lại sản phẩm thì
 * món vừa bấm được lưu luôn; Quản trị viên không thấy nút.
 */
function WishlistButton({ productId }) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isCustomer = user?.role === 'CUSTOMER';
  const {
    data,
    error: loadError,
    reload,
  } = useApiData(isCustomer ? `wishlist:${user.id}` : null, getWishlistIds);
  // Danh sách sau lần bấm gần nhất; null = dùng danh sách vừa tải.
  const [ids, setIds] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  // Đã bấm "Yêu thích" trước khi đăng nhập thì lưu luôn, không bắt bấm lại. Quay về trang mà chưa
  // đăng nhập thì bỏ lần bấm đó.
  useEffect(() => {
    if (authLoading || !takeWish(productId) || !isCustomer) return;
    addToWishlist(productId)
      .then(setIds)
      .catch((err) => setError(getErrorMessage(err, 'Không cập nhật được danh sách yêu thích')));
  }, [authLoading, isCustomer, productId]);

  if (authLoading || user?.role === 'ADMIN') return null;

  const liked = (ids ?? data ?? []).includes(productId);

  const toggle = async () => {
    if (!isCustomer) {
      rememberWish(productId);
      navigate('/login', {
        state: { from: `${location.pathname}${location.search}${location.hash}` },
      });
      return;
    }
    setPending(true);
    setError('');
    try {
      setIds(await (liked ? removeFromWishlist(productId) : addToWishlist(productId)));
    } catch (err) {
      setError(getErrorMessage(err, 'Không cập nhật được danh sách yêu thích'));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="wishlist-action">
      <button
        type="button"
        className={`btn btn-ghost wishlist-btn${liked ? ' is-liked' : ''}`}
        aria-pressed={liked}
        disabled={pending || (isCustomer && data === null && ids === null && !loadError)}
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
      {loadError && ids === null && (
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
