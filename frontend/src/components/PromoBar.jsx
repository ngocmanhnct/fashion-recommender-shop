import { formatPrice } from '../services/format';
import Icon from './Icon';

/** Dải thông báo miễn phí vận chuyển trên cùng trang, có nút ẩn. */
function PromoBar({ freeShippingFrom, onHide }) {
  return (
    <div className="promo-bar">
      <div className="container promo-inner">
        <Icon name="gift" size={18} />
        <p>Miễn phí vận chuyển cho đơn từ {formatPrice(freeShippingFrom)}</p>
        <button type="button" className="promo-close" onClick={onHide}>
          <Icon name="close" size={16} />
          <span className="visually-hidden">Ẩn thông báo</span>
        </button>
      </div>
    </div>
  );
}

export default PromoBar;
