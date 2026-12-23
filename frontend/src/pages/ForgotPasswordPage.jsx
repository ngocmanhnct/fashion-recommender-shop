import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import AuthCard from '../components/AuthCard';
import AuthField from '../components/AuthField';
import { requestPasswordReset } from '../services/authApi';
import { getErrorMessage, getFieldErrors } from '../services/errorMessage';
import { rememberReturnPath, returnState } from '../services/returnPath';

/**
 * Trang /forgot-password (chức năng 21, BR-47): nhập email để nhận liên kết đặt lại mật khẩu. Câu
 * báo sau khi gửi giống nhau dù email có tài khoản hay không, để không dò được email đã đăng ký.
 */
function ForgotPasswordPage() {
  const location = useLocation();
  // Trang đang muốn vào trước khi phải đăng nhập (vd /checkout): giữ khi quay lại đăng nhập, và nhớ
  // cho tab mở từ liên kết trong email.
  const loginState = returnState(location.state?.from);
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState(null);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setSubmitting(true);
    try {
      await requestPasswordReset(email.trim());
      rememberReturnPath(location.state?.from);
      setSentTo(email.trim());
    } catch (err) {
      setError(getErrorMessage(err, 'Không gửi được yêu cầu'));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (sentTo) {
    return (
      <AuthCard title="Kiểm tra hộp thư">
        <p role="status">
          Nếu <strong>{sentTo}</strong> có tài khoản, liên kết đặt lại mật khẩu đã được gửi tới hộp
          thư đó. Liên kết dùng được 1 lần và hết hạn sau 30 phút.
        </p>
        <p className="muted small">
          Không thấy email thì xem thư mục Spam, hoặc gửi lại sau 1 phút.
        </p>
        <button
          type="button"
          className="btn btn-ghost btn-block"
          onClick={() => {
            setEmail(sentTo);
            setSentTo(null);
          }}
        >
          Gửi lại
        </button>
        <p className="muted">
          <Link to="/login" state={loginState}>
            Quay lại đăng nhập
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Quên mật khẩu">
      <p className="muted">Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết để đặt mật khẩu mới.</p>
      <form onSubmit={handleSubmit} noValidate>
        <AuthField
          icon="mail"
          label="Email"
          error={fieldErrors.email}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
        {error && <p className="alert alert-error">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? 'Đang gửi...' : 'Gửi liên kết'}
        </button>
      </form>
      <p className="muted">
        Nhớ ra mật khẩu?{' '}
        <Link to="/login" state={loginState}>
          Đăng nhập
        </Link>
      </p>
    </AuthCard>
  );
}

export default ForgotPasswordPage;
