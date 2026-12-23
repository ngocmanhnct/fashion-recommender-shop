import { formatPrice } from '../services/format';
import { FREE_SHIPPING_FROM, SHIPPING_FEE } from '../services/shipping';
import Icon from './Icon';

const PERKS = [
  { icon: 'truck', title: 'Giao toàn quốc', text: `Đồng giá ${formatPrice(SHIPPING_FEE)}` },
  { icon: 'gift', title: 'Miễn phí giao hàng', text: `Đơn từ ${formatPrice(FREE_SHIPPING_FROM)}` },
  { icon: 'card', title: 'Thanh toán linh hoạt', text: 'COD hoặc VNPay' },
];

/** 3 cam kết giao hàng, thanh toán (trang chủ, trang chi tiết sản phẩm). */
function Perks() {
  return (
    <ul className="perks">
      {PERKS.map((perk) => (
        <li key={perk.title}>
          <span className="perk-icon">
            <Icon name={perk.icon} size={22} />
          </span>
          <strong>{perk.title}</strong>
          <span>{perk.text}</span>
        </li>
      ))}
    </ul>
  );
}

export default Perks;
