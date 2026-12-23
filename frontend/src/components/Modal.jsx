import { useEffect } from 'react';
import { createPortal } from 'react-dom';

/**
 * Khung chung của mọi hộp thoại: nền tối phủ trang, hộp ở giữa. Phím Esc hoặc bấm ra nền tối gọi
 * onClose. initialFocusRef: nút nhận con trỏ bàn phím lúc mở. role, aria-*: gắn vào hộp.
 */
function Modal({ className = '', initialFocusRef, onClose, children, role = 'dialog', ...aria }) {
  // Lúc mở: khóa cuộn và khóa phần trang phía sau (bàn phím không đi ra ngoài hộp), đưa con trỏ
  // bàn phím vào hộp. Lúc đóng: trả con trỏ về nút đã mở hộp.
  useEffect(() => {
    const opener = document.activeElement;
    const root = document.getElementById('root');
    const { overflow } = document.body.style;
    initialFocusRef.current?.focus();
    document.body.style.overflow = 'hidden';
    root?.setAttribute('inert', '');
    return () => {
      document.body.style.overflow = overflow;
      root?.removeAttribute('inert');
      opener?.focus?.();
    };
  }, [initialFocusRef]);

  // Nghe ở pha capture và chặn lại: Esc chỉ đóng hộp trên cùng, không đóng luôn ngăn kéo hay bảng
  // đang mở phía sau.
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onClose]);

  // Gắn thẳng vào body: phần tử cha có hiệu ứng transform làm position: fixed bám theo phần tử đó.
  return createPortal(
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`modal ${className}`.trim()} role={role} aria-modal="true" {...aria}>
        {children}
      </div>
    </div>,
    document.body
  );
}

export default Modal;
