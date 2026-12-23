import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { getErrorMessage } from '../services/errorMessage';
import { getProduct } from '../services/productApi';
import Icon from './Icon';
import ProductImage from './ProductImage';
import VariantPicker from './VariantPicker';

/**
 * Hộp thêm nhanh vào giỏ, mở từ nút "Thêm vào giỏ" trên thẻ sản phẩm: chọn màu, cỡ, số lượng như ở
 * trang chi tiết mà không rời trang đang xem. product: dữ liệu của thẻ (tên, ảnh); biến thể thì tải
 * khi mở. Thêm xong thì tự đóng; nút ✕, phím Esc hoặc bấm ra nền tối cũng đóng.
 */
function QuickAddDialog({ product, onClose }) {
  const titleId = useId();
  const closeRef = useRef(null);
  const { data, error, loading, reload } = useApiData(String(product.id), getProduct);

  // Lúc mở: khóa cuộn và khóa phần trang phía sau (bàn phím không đi ra ngoài hộp), con trỏ bàn
  // phím vào nút đóng. Lúc đóng: trả con trỏ về nút đã mở hộp.
  useEffect(() => {
    const opener = document.activeElement;
    const root = document.getElementById('root');
    const { overflow } = document.body.style;
    closeRef.current?.focus();
    document.body.style.overflow = 'hidden';
    root?.setAttribute('inert', '');
    return () => {
      document.body.style.overflow = overflow;
      root?.removeAttribute('inert');
      opener?.focus?.();
    };
  }, []);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Gắn thẳng vào body: thẻ sản phẩm có hiệu ứng transform làm position: fixed bám theo thẻ.
  return createPortal(
    <div
      className="quick-add-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="quick-add" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="quick-add-head">
          <ProductImage
            src={product.thumbnailUrl}
            productId={product.id}
            categoryName={product.categoryName}
          />
          <div>
            <h2 id={titleId}>{product.name}</h2>
            <Link to={`/products/${product.id}`} onClick={onClose}>
              Xem chi tiết
            </Link>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} ref={closeRef}>
            <Icon name="close" size={18} />
            <span className="visually-hidden">Đóng</span>
          </button>
        </div>
        {loading && <p className="muted">Đang tải phân loại...</p>}
        {error && (
          <div className="alert alert-error" role="alert">
            <p>{getErrorMessage(error, 'Không tải được sản phẩm, vui lòng thử lại')}</p>
            <button type="button" className="btn btn-ghost" onClick={reload}>
              Thử lại
            </button>
          </div>
        )}
        {data && <VariantPicker product={data} onAdded={onClose} />}
      </div>
    </div>,
    document.body
  );
}

export default QuickAddDialog;
