import { Link } from 'react-router';

function NotFoundPage() {
  return (
    <div className="not-found">
      <p className="not-found-code" aria-hidden="true">
        404
      </p>
      <h1>Không tìm thấy trang</h1>
      <p>Đường dẫn này không còn hoặc đã bị gõ sai.</p>
      <Link to="/" className="btn btn-lg hero-cta">
        Về trang chủ
      </Link>
    </div>
  );
}

export default NotFoundPage;
