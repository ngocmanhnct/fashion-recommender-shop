import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import AuthCard from '../components/AuthCard';
import AuthField from '../components/AuthField';
import BirthdateField from '../components/BirthdateField';
import Icon from '../components/Icon';
import SocialLogin from '../components/SocialLogin';
import { useAuth } from '../hooks/useAuth';
import { getErrorMessage, getFieldErrors } from '../services/errorMessage';
import { birthdateError, birthdateToIso, passwordError } from '../services/registerForm';
import { landingPath, returnState } from '../services/returnPath';

const GENDERS = [
  { value: 'MALE', label: 'Nam' },
  { value: 'FEMALE', label: 'Nữ' },
  { value: 'OTHER', label: 'Khác' },
];

const EMPTY_FORM = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  gender: '',
  birthdate: '',
};

function RegisterPage() {
  const { user, register } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [birthdateDone, setBirthdateDone] = useState(false);

  // Đăng ký xong là đã đăng nhập: về trang đang muốn vào trước khi bị đưa tới đăng nhập/đăng ký
  // (vd bước thanh toán, US-08), không có thì về trang chủ.
  if (user) {
    return <Navigate to={landingPath(user, location.state?.from)} replace />;
  }

  // Lỗi thấy được ngay khi gõ; sửa ô nào thì bỏ lỗi cũ (của lần gửi trước) ở ô đó.
  const liveErrors = {
    password: passwordError(form.password),
    confirmPassword:
      form.confirmPassword && form.confirmPassword !== form.password
        ? 'Mật khẩu nhập lại không khớp'
        : '',
    birthdate: birthdateError(form.birthdate, birthdateDone),
  };
  const errorOf = (field) => liveErrors[field] || fieldErrors[field];

  const setField = (field, value) => {
    setForm({ ...form, [field]: value });
    setFieldErrors({ ...fieldErrors, [field]: undefined });
  };
  const update = (field) => (e) => setField(field, e.target.value);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setFieldErrors({ confirmPassword: 'Mật khẩu nhập lại không khớp' });
      return;
    }
    setFieldErrors({});
    setBirthdateDone(true);
    if (passwordError(form.password) || birthdateError(form.birthdate, true)) return;
    setSubmitting(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        gender: form.gender || null,
        birthdate: birthdateToIso(form.birthdate),
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Đăng ký không thành công'));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard title="Đăng ký" lead="Bắt đầu hành trình mua sắm cùng Fashion Shop!">
      <form onSubmit={handleSubmit} noValidate>
        <AuthField
          icon="user"
          label="Họ và tên"
          error={fieldErrors.fullName}
          value={form.fullName}
          onChange={update('fullName')}
          autoComplete="name"
        />
        <AuthField
          icon="mail"
          label="Email"
          error={fieldErrors.email}
          type="email"
          value={form.email}
          onChange={update('email')}
          autoComplete="email"
        />
        <AuthField
          icon="lock"
          label="Mật khẩu"
          error={errorOf('password')}
          type="password"
          value={form.password}
          onChange={update('password')}
          autoComplete="new-password"
        />
        <AuthField
          icon="lock"
          label="Nhập lại mật khẩu"
          error={errorOf('confirmPassword')}
          type="password"
          value={form.confirmPassword}
          onChange={update('confirmPassword')}
          autoComplete="new-password"
        />
        <BirthdateField
          label="Ngày sinh (không bắt buộc)"
          error={errorOf('birthdate')}
          value={form.birthdate}
          onChange={(value) => setField('birthdate', value)}
          onFocus={() => setBirthdateDone(false)}
          onBlur={() => setBirthdateDone(true)}
        />
        <fieldset className="auth-radios">
          <legend>Giới tính (không bắt buộc)</legend>
          {/* Không bắt buộc: bấm lại vào mục đang chọn để bỏ chọn */}
          {GENDERS.map(({ value, label }) => (
            <label key={label}>
              <input
                type="radio"
                name="gender"
                value={value}
                checked={form.gender === value}
                onChange={update('gender')}
                onClick={() => form.gender === value && setField('gender', '')}
              />
              {label}
            </label>
          ))}
          {fieldErrors.gender && <span className="field-error">{fieldErrors.gender}</span>}
        </fieldset>
        {error && <p className="alert alert-error">{error}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          <Icon name="userPlus" size={22} />
          {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký'}
        </button>
      </form>
      <SocialLogin action="đăng ký" />
      <p className="auth-switch">
        Đã có tài khoản?{' '}
        <Link to="/login" state={returnState(location.state?.from)}>
          Đăng nhập ngay <Icon name="arrow" size={16} />
        </Link>
      </p>
    </AuthCard>
  );
}

export default RegisterPage;
