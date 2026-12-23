import { useState } from 'react';

// Biểu tượng giữ màu thương hiệu của từng bên nên không dùng biến màu của giao diện.
const PROVIDERS = [
  {
    name: 'Google',
    logo: (
      <>
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
        />
      </>
    ),
  },
  {
    name: 'Facebook',
    logo: (
      <>
        <circle cx="12" cy="12" r="11" fill="#1877F2" />
        <path
          fill="#FFFFFF"
          d="M13.4 23v-8h2.7l.5-3.2h-3.2V9.8c0-.9.4-1.7 1.8-1.7h1.5V5.3s-1.3-.2-2.5-.2c-2.6 0-4.2 1.5-4.2 4.3v2.4H7.2V15H10v8a11 11 0 0 0 3.4 0Z"
        />
      </>
    ),
  },
  {
    name: 'Apple',
    logo: (
      <path
        fill="currentColor"
        d="M17.05 12.54c-.03-2.8 2.29-4.15 2.39-4.21-1.3-1.91-3.33-2.17-4.05-2.2-1.72-.17-3.36 1.01-4.24 1.01-.87 0-2.22-.99-3.65-.96-1.88.03-3.61 1.09-4.58 2.77-1.95 3.39-.5 8.41 1.4 11.16.93 1.35 2.04 2.86 3.5 2.8 1.4-.06 1.93-.91 3.63-.91 1.69 0 2.17.91 3.65.88 1.51-.03 2.47-1.37 3.39-2.73 1.07-1.57 1.51-3.08 1.53-3.16-.03-.01-2.94-1.13-2.97-4.45ZM14.26 4.3c.77-.94 1.3-2.24 1.15-3.54-1.12.05-2.47.74-3.27 1.68-.72.83-1.35 2.16-1.18 3.43 1.25.1 2.52-.63 3.3-1.57Z"
      />
    ),
  },
];

/**
 * Hàng nút đăng nhập bằng tài khoản mạng xã hội. Backend chưa hỗ trợ nên bấm vào chỉ báo rõ là chưa
 * dùng được. action: "đăng nhập" hoặc "đăng ký".
 */
function SocialLogin({ action }) {
  const [picked, setPicked] = useState('');
  return (
    <div className="auth-social">
      <p className="auth-divider">Hoặc {action} bằng</p>
      <div className="auth-social-list">
        {PROVIDERS.map(({ name, logo }) => (
          <button key={name} type="button" aria-label={name} onClick={() => setPicked(name)}>
            <svg viewBox="0 0 24 24" width={28} height={28} aria-hidden="true">
              {logo}
            </svg>
          </button>
        ))}
      </div>
      {picked && (
        <p className="auth-social-note" role="status">
          Chưa hỗ trợ {action} bằng {picked}, bạn dùng email giúp nhé.
        </p>
      )}
    </div>
  );
}

export default SocialLogin;
