import { useState } from 'react';
import { Link } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { getErrorMessage } from '../services/errorMessage';
import { loadProductPage, productsPath, toSearchParams } from '../services/productQuery';
import Icon from './Icon';
import ProductGrid from './ProductGrid';

const SIZE = '5';
const TABS = [
  { name: 'Bán chạy', criteria: { sort: 'POPULAR' } },
  { name: 'Hàng mới về', criteria: { sort: 'NEWEST' } },
  { name: 'Dưới 300K', criteria: { maxPrice: 300000 } },
];

function requestKey(criteria) {
  const params = toSearchParams(criteria);
  params.set('size', SIZE);
  return params.toString();
}

/**
 * Khối "Sản phẩm nổi bật" ở trang chủ (BR-22): 1 hàng sản phẩm, đổi danh sách bằng 3 nút. Lúc tải
 * danh sách khác thì danh sách cũ vẫn hiện (mờ đi) để trang không giật.
 */
function FeaturedProducts() {
  const [active, setActive] = useState(0);
  const { criteria } = TABS[active];
  const { data, lastData, error, loading, reload } = useApiData(
    requestKey(criteria),
    loadProductPage
  );
  const shown = data ?? (loading ? lastData : null);

  return (
    <section className="product-section featured five-up" aria-busy={loading}>
      <div className="section-header">
        <h2>Sản phẩm nổi bật</h2>
        <div className="featured-tabs" role="group" aria-label="Chọn danh sách sản phẩm nổi bật">
          {TABS.map((tab, index) => (
            <button
              key={tab.name}
              type="button"
              className="chip"
              aria-pressed={index === active}
              onClick={() => setActive(index)}
            >
              {tab.name}
            </button>
          ))}
        </div>
        <Link to={productsPath(criteria)} className="section-more">
          Xem tất cả
          <Icon name="arrow" size={16} />
        </Link>
      </div>
      {error && (
        <div className="alert alert-error">
          <p>{getErrorMessage(error)}</p>
          <button type="button" className="btn btn-ghost" onClick={reload}>
            Thử lại
          </button>
        </div>
      )}
      {!shown && loading && <p className="muted">Đang tải...</p>}
      {shown?.content.length === 0 && <p className="muted">Chưa có sản phẩm nào.</p>}
      {shown?.content.length > 0 && (
        <div className={loading ? 'results is-loading' : 'results'}>
          <ProductGrid products={shown.content} />
        </div>
      )}
    </section>
  );
}

export default FeaturedProducts;
