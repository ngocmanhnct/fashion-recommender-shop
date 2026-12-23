import { useId, useRef } from 'react';
import Modal from './Modal';

/**
 * Hộp hỏi lại trước khi làm, mở bằng useConfirm(). danger: thao tác xóa, hủy, dừng; nút đồng ý màu
 * đỏ và con trỏ bàn phím đặt sẵn ở nút từ chối để lỡ bấm Enter không mất gì.
 */
function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Đồng ý',
  cancelLabel = 'Không',
  danger = false,
  onAnswer,
}) {
  const titleId = useId();
  const messageId = useId();
  const focusRef = useRef(null);
  return (
    <Modal
      className="confirm-dialog"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={message ? messageId : undefined}
      initialFocusRef={focusRef}
      onClose={() => onAnswer(false)}
    >
      <h2 id={titleId}>{title}</h2>
      {message && <p id={messageId}>{message}</p>}
      <div className="confirm-actions">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => onAnswer(false)}
          ref={danger ? focusRef : undefined}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className={danger ? 'btn btn-danger' : 'btn btn-primary'}
          onClick={() => onAnswer(true)}
          ref={danger ? undefined : focusRef}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export default ConfirmDialog;
