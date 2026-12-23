import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { getErrorMessage } from '../services/errorMessage';
import { takeWish } from '../services/pendingWish';
import { addToWishlist, getWishlistIds, removeFromWishlist } from '../services/wishlistApi';
import { WishlistContext } from './wishlistContext';

// Các trang của luồng đăng nhập: khách còn ở đây thì vẫn giữ món vừa bấm "Yêu thích".
const LOGIN_FLOW_PATHS = new Set(['/login', '/register', '/forgot-password', '/reset-password']);

/**
 * Mã các sản phẩm yêu thích của khách hàng đang đăng nhập (US-14), tải 1 lần dùng chung cho mọi
 * nút trái tim trên trang (mỗi thẻ sản phẩm có 1 nút).
 *
 * Món khách bấm khi chưa đăng nhập được lưu ngay sau khi đăng nhập xong; khách bỏ dở, rời các
 * trang đăng nhập thì bỏ lần bấm đó.
 */
function WishlistProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const { pathname } = useLocation();
  const isCustomer = user?.role === 'CUSTOMER';
  const userKey = isCustomer ? `wishlist:${user.id}` : null;
  const { data, error: loadError, reload } = useApiData(userKey, getWishlistIds);
  // Danh sách sau lần bấm gần nhất, kèm tài khoản của nó: đổi tài khoản thì không dùng nữa.
  const [changed, setChanged] = useState({ key: null, ids: null });
  const [pendingFailure, setPendingFailure] = useState(null);
  const ids = userKey !== null && changed.key === userKey ? changed.ids : data;

  const applyChange = useCallback(
    (productId, liked, result) => {
      setChanged((prev) => {
        // Bấm nhanh nhiều thẻ thì phản hồi có thể về lệch thứ tự: chỉ sửa đúng món vừa bấm, không
        // lấy cả danh sách trong phản hồi.
        const base = prev.key === userKey ? prev.ids : data;
        if (!base) return { key: userKey, ids: result };
        const others = base.filter((id) => id !== productId);
        return { key: userKey, ids: liked ? [...others, productId] : others };
      });
    },
    [userKey, data]
  );

  const setLiked = useCallback(
    async (productId, liked) => {
      const result = await (liked ? addToWishlist(productId) : removeFromWishlist(productId));
      applyChange(productId, liked, result);
    },
    [applyChange]
  );

  useEffect(() => {
    if (authLoading) return;
    if (!isCustomer) {
      if (!LOGIN_FLOW_PATHS.has(pathname)) takeWish();
      return;
    }
    const productId = takeWish();
    if (productId === null) return;
    addToWishlist(productId)
      .then((result) => applyChange(productId, true, result))
      .catch((err) =>
        setPendingFailure({
          productId,
          message: getErrorMessage(err, 'Không cập nhật được danh sách yêu thích'),
        })
      );
  }, [authLoading, isCustomer, pathname, applyChange]);

  const value = useMemo(
    () => ({ ids, loadError, reload, setLiked, pendingFailure }),
    [ids, loadError, reload, setLiked, pendingFailure]
  );
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export default WishlistProvider;
