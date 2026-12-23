import { useId, useRef } from 'react';
import { Link } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { getErrorMessage } from '../services/errorMessage';
import { getProduct } from '../services/productApi';
import Icon from './Icon';
import Modal from './Modal';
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

  return (
    <Modal
      className="quick-add"
      aria-labelledby={titleId}
      initialFocusRef={closeRef}
      onClose={onClose}
    >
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
    </Modal>
  );
}

export default QuickAddDialog;
