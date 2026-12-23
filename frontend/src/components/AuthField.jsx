import { useId, useState } from 'react';
import Icon from './Icon';

/**
 * Ô nhập của các trang đăng nhập, đăng ký, đặt lại mật khẩu: biểu tượng bên trái, nhãn nằm trong ô và
 * thu nhỏ lên trên khi đang gõ hoặc đã có chữ (vẫn đọc được nhãn sau khi điền). Ô mật khẩu có nút
 * hiện, ẩn. note: phần chú thích nhỏ sau nhãn; children: nút thêm ở cuối ô.
 */
function AuthField({ icon, label, note, error, type = 'text', children, ...inputProps }) {
  const id = useId();
  const errorId = `${id}-error`;
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const filled = Boolean(inputProps.value || inputProps.placeholder);
  const shared = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : undefined,
    ...inputProps,
  };

  return (
    <div className="auth-field">
      <div className={filled ? 'auth-field-box is-filled' : 'auth-field-box'}>
        <Icon name={icon} size={22} />
        <input type={isPassword && visible ? 'text' : type} {...shared} />
        <label htmlFor={id}>
          {label}
          {note && <small> {note}</small>}
        </label>
        {children}
        {isPassword && (
          <button
            type="button"
            className="auth-field-toggle"
            aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            onClick={() => setVisible(!visible)}
          >
            <Icon name={visible ? 'eye' : 'eyeOff'} size={22} />
          </button>
        )}
      </div>
      {error && (
        <span id={errorId} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

export default AuthField;
