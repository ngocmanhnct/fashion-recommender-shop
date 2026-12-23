/**
 * Thẻ trắng của 1 trang đăng nhập, đăng ký, quên hay đặt lại mật khẩu: tiêu đề, lời dẫn (không bắt
 * buộc) rồi tới form truyền qua children.
 */
function AuthCard({ title, lead, children }) {
  return (
    <div className="auth-card">
      <svg className="auth-spark" viewBox="0 0 48 56" aria-hidden="true">
        <path d="M5 26 12 5M20 34 40 19M27 52l19-2" />
      </svg>
      <h1>{title}</h1>
      {lead && <p className="auth-lead">{lead}</p>}
      {children}
    </div>
  );
}

export default AuthCard;
