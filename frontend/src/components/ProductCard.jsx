import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { useCart } from '../hooks/useCart';
import { useWishlistToggle } from '../hooks/useWishlist';
import { formatNumber, formatPriceRange, formatRating } from '../services/format';
import Icon from './Icon';
import ProductImage from './ProductImage';
import QuickAddDialog from './QuickAddDialog';

/**
 * Thẻ sản phẩm trong lưới: ảnh và phần chữ là 1 liên kết tới trang chi tiết; nút trái tim và nút
 * "Thêm vào giỏ" nằm cạnh liên kết (không lồng trong liên kết). Điểm đánh giá chỉ hiện khi đã có
 * đánh giá, số đã bán chỉ hiện khi lớn hơn 0. Quản trị viên không thấy 2 nút.
 * reason: lý do gợi ý (danh sách sản phẩm liên quan), không bắt buộc.
 * onClick: gọi khi khách mở sản phẩm, tức bấm vào thẻ hoặc mở hộp thêm vào giỏ (ghi lượt bấm gợi
 * ý), không bắt buộc.
 * isNew: hiện nhãn "Mới" (sản phẩm vừa vào danh sách gợi ý), không bắt buộc.
 * showWish: false thì ẩn trái tim (trang Yêu thích đã có nút bỏ riêng).
 */
function ProductCard({ product, reason, onClick, isNew = false, showWish = true }) {
  const { mode: cartMode } = useCart();
  const hasRating = product.ratingAverage != null;
  const hasSold = product.soldCount > 0;
  const canBuy = cartMode !== 'none';
  return (
    <div className="product-card">
      <Link to={`/products/${product.id}`} className="product-card-link" onClick={onClick}>
        <span className="product-card-media">
          <ProductImage
            src={product.thumbnailUrl}
            productId={product.id}
            categoryName={product.categoryName}
          />
          {!product.inStock && !canBuy && <span className="badge badge-soldout">Hết hàng</span>}
          {isNew && <span className="badge badge-new">Mới</span>}
        </span>
        <span className="product-card-body">
          <span className="product-card-name">{product.name}</span>
          <span className="product-card-price">
            {formatPriceRange(product.minPrice, product.maxPrice)}
          </span>
          {(hasRating || hasSold) && (
            <span className="product-card-meta">
              {hasRating && (
                <span>
                  <span className="product-card-star" aria-hidden="true">
                    ★{' '}
                  </span>
                  {formatRating(product.ratingAverage)}
                  <span className="visually-hidden"> trên 5 sao</span>
                </span>
              )}
              {hasSold && <span>Đã bán {formatNumber(product.soldCount)}</span>}
            </span>
          )}
          {reason && <span className="product-card-reason">{reason}</span>}
        </span>
      </Link>
      {showWish && <CardWishButton product={product} />}
      {canBuy && <CardCartButton product={product} ready={cartMode !== null} onOpen={onClick} />}
    </div>
  );
}

/** Nút tròn trái tim ở góc phải ảnh; lỗi hiện ở cuối thẻ. */
function CardWishButton({ product }) {
  const { visible, liked, disabled, error, toggle } = useWishlistToggle(product.id);
  if (!visible) return null;
  return (
    <>
      <button
        type="button"
        className={liked ? 'product-card-wish is-liked' : 'product-card-wish'}
        aria-pressed={liked}
        aria-label={`Lưu ${product.name} vào danh sách yêu thích`}
        disabled={disabled}
        onClick={toggle}
      >
        <Icon name="heart" />
      </button>
      {error && (
        <p className="product-card-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** Nút "Thêm vào giỏ": mở hộp chọn phân loại, số lượng. ready = false khi giỏ hàng chưa sẵn sàng. */
function CardCartButton({ product, ready, onOpen }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!product.inStock) {
    return (
      <button type="button" className="btn product-card-cart" disabled>
        Hết hàng
      </button>
    );
  }
  return (
    <>
      <button
        type="button"
        className="btn product-card-cart"
        aria-haspopup="dialog"
        disabled={!ready}
        onClick={() => {
          onOpen?.();
          setOpen(true);
        }}
      >
        <Icon name="cart" size={18} />
        Thêm vào giỏ
        <span className="visually-hidden">: {product.name}</span>
      </button>
      {open && <QuickAddDialog product={product} onClose={close} />}
    </>
  );
}

export default ProductCard;
