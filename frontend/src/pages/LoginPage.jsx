import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import AuthCard from '../components/AuthCard';
import AuthField from '../components/AuthField';
import Icon from '../components/Icon';
import SocialLogin from '../components/SocialLogin';
import { useAuth } from '../hooks/useAuth';
import { getErrorMessage, getFieldErrors } from '../services/errorMessage';
import { landingPath, returnState } from '../services/returnPath';

function LoginPage() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Đăng nhập xong (hoặc đã đăng nhập từ trước) thì chuyển trang ngay tại đây: về trang đang muốn
  // vào trước khi bị đưa tới /login nếu hợp vai trò, không thì admin vào /admin, khách về trang chủ.
  if (user) {
    return <Navigate to={landingPath(user, location.state?.from)} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(email.trim(), password, remember);
    } catch (err) {
      // 401 sai email/mật khẩu, 429 bị khóa tạm do sai nhiều lần: backend đã viết sẵn thông báo.
      setError(getErrorMessage(err, 'Đăng nhập không thành công'));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard title="Đăng nhập" lead="Chào mừng bạn quay trở lại Fashion Shop!">
      {location.state?.notice && (
        <p className="alert alert-success" role="status">
          {location.state.notice}
        </p>
      )}
      <form onSubmit={handleSubmit} noValidate>
        <AuthField
          icon="mail"
          label="Email"
          error={fieldErrors.email}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <AuthField
          icon="lock"
          label="Mật khẩu"
          error={fieldErrors.password}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        <div className="auth-options">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Ghi nhớ đăng nhập
          </label>
          <Link to="/forgot-password" state={returnState(location.state?.from)}>
            Quên mật khẩu?
          </Link>
        </div>
        {error && <p className="alert alert-error">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          <Icon name="login" size={22} />
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
      <SocialLogin action="đăng nhập" />
      <p className="auth-switch">
        Chưa có tài khoản?{' '}
        <Link to="/register" state={returnState(location.state?.from)}>
          Đăng ký ngay <Icon name="arrow" size={16} />
        </Link>
      </p>
    </AuthCard>
  );
}

export default LoginPage;
