import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import FormField from '../components/FormField';
import { useAuth } from '../hooks/useAuth';
import { resetPassword } from '../services/authApi';
import { getErrorMessage, getFieldErrors } from '../services/errorMessage';
import { takeReturnPath } from '../services/returnPath';

/**
 * Trang /reset-password?token=... (chức năng 21, BR-47), mở từ liên kết trong email: đặt mật khẩu
 * mới rồi chuyển tới trang đăng nhập. Liên kết sai, đã dùng hoặc hết hạn thì mời xin liên kết mới.
 *
 * Trình duyệt đang đăng nhập sẵn (có thể là tài khoản khác, vd admin) thì đăng xuất trước khi sang
 * trang đăng nhập: nếu không, trang đăng nhập thấy phiên cũ và chuyển thẳng đi, không đăng nhập
 * được bằng mật khẩu vừa đặt. Đăng nhập xong thì quay lại trang đã nhớ lúc xin liên kết (nếu có).
 */
function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [form, setForm] = useState({ newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (!token) {
    return (
      <div className="auth-card">
        <h1>Đặt lại mật khẩu</h1>
        <p className="alert alert-error">
          Liên kết thiếu mã đặt lại mật khẩu. Hãy mở đúng liên kết trong email, hoặc xin liên kết
          mới.
        </p>
        <Link to="/forgot-password" className="btn btn-primary btn-block">
          Xin liên kết mới
        </Link>
      </div>
    );
  }

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.newPassword !== form.confirmPassword) {
      setFieldErrors({ confirmPassword: 'Mật khẩu nhập lại không khớp' });
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await resetPassword(token, form.newPassword);
      if (user) logout();
      const from = takeReturnPath();
      navigate('/login', {
        replace: true,
        state: {
          notice: 'Đã đặt mật khẩu mới. Hãy đăng nhập bằng mật khẩu mới.',
          ...(from && { from }),
        },
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Không đặt lại được mật khẩu'));
      setFieldErrors(getFieldErrors(err));
      setSubmitting(false);
    }
  };

  // Lỗi không gắn với ô nào là lỗi của liên kết (không hợp lệ, đã dùng, hết hạn).
  const linkError = error && Object.keys(fieldErrors).length === 0;

  return (
    <div className="auth-card">
      <h1>Đặt lại mật khẩu</h1>
      {user && (
        <p className="alert alert-warning" role="status">
          Bạn đang đăng nhập bằng {user.email}. Đặt mật khẩu mới xong, trình duyệt sẽ đăng xuất để
          bạn đăng nhập lại.
        </p>
      )}
      <form onSubmit={handleSubmit} noValidate>
        <FormField
          label="Mật khẩu mới (8 ký tự trở lên, có chữ và số)"
          error={fieldErrors.newPassword}
        >
          <input
            type="password"
            value={form.newPassword}
            onChange={update('newPassword')}
            autoComplete="new-password"
          />
        </FormField>
        <FormField label="Nhập lại mật khẩu mới" error={fieldErrors.confirmPassword}>
          <input
            type="password"
            value={form.confirmPassword}
            onChange={update('confirmPassword')}
            autoComplete="new-password"
          />
        </FormField>
        {error && <p className="alert alert-error">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? 'Đang lưu...' : 'Đặt mật khẩu mới'}
        </button>
      </form>
      {linkError && (
        <p className="muted">
          <Link to="/forgot-password">Xin liên kết mới</Link>
        </p>
      )}
    </div>
  );
}

export default ResetPasswordPage;
