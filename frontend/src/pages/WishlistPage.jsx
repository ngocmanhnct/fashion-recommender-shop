import { Link } from 'react-router';
import EmptyState from '../components/EmptyState';
import ProductCard from '../components/ProductCard';
import { useApiData } from '../hooks/useApiData';
import { getErrorMessage } from '../services/errorMessage';
import { getWishlist } from '../services/wishlistApi';

/**
 * Trang "Yêu thích" (US-14): các sản phẩm khách hàng đã lưu, thêm sau đứng trước, bấm trái tim đỏ
 * trên thẻ để bỏ yêu thích. Sản phẩm vừa bỏ vẫn hiện với trái tim chưa tô (bấm lại để thích lại),
 * lần tải trang sau mới mất. Sản phẩm hết hàng vẫn hiện (thẻ ghi "Hết hàng"), sản phẩm đã ngừng bán
 * thì không.
 */
function WishlistPage() {
  const { data, error, loading, reload } = useApiData('wishlist', getWishlist);

  return (
    <div>
      <h1>Sản phẩm yêu thích</h1>
      <WishlistContent items={data} loading={loading} error={error} onRetry={reload} />
    </div>
  );
}

function WishlistContent({ items, loading, error, onRetry }) {
  if (loading) return <p className="muted">Đang tải danh sách yêu thích...</p>;
  if (error) {
    return (
      <div className="alert alert-error">
        <p>{getErrorMessage(error, 'Không tải được danh sách yêu thích')}</p>
        <button type="button" className="btn btn-ghost" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <EmptyState icon="heart">
        <p>Bạn chưa lưu sản phẩm nào. Bấm hình trái tim trên sản phẩm để xem lại sau.</p>
        <Link to="/products" className="btn btn-primary">
          Xem sản phẩm
        </Link>
      </EmptyState>
    );
  }
  return (
    <div className="product-grid-container">
      <ul className="product-grid">
        {items.map(({ product }) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default WishlistPage;
