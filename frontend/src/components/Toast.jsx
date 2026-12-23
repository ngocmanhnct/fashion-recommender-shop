import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import Icon from './Icon';

const MIN_DURATION = 5000;
// Câu dài thì để lâu hơn cho kịp đọc.
const DURATION_PER_CHAR = 60;

/**
 * Thông báo nổi ở góc phải trên, tự tắt sau vài giây; đang rê chuột hoặc đặt con trỏ bàn phím vào
 * thì chưa tắt. Không tạo trực tiếp mà gọi hook useToast.
 */
function Toast({ message, link, onClose }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused) return undefined;
    const duration = Math.max(MIN_DURATION, message.length * DURATION_PER_CHAR);
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [paused, message, onClose]);

  // Gắn thẳng vào body: #root bị khóa (inert) trong lúc có hộp thoại mở.
  return createPortal(
    <div
      className="toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <span className="toast-icon">
        <Icon name="check" size={16} />
      </span>
      <p role="status">
        {message}
        {link && (
          <>
            {' '}
            <Link to={link.to} onClick={onClose}>
              {link.label}
            </Link>
          </>
        )}
      </p>
      <button type="button" className="icon-btn" onClick={onClose}>
        <Icon name="close" size={16} />
        <span className="visually-hidden">Tắt thông báo</span>
      </button>
    </div>,
    document.body
  );
}

export default Toast;
