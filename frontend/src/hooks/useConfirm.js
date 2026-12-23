import { useContext } from 'react';
import { ConfirmContext } from '../context/confirmContext';

/**
 * Trả về hàm hỏi lại trước khi làm: `if (!(await confirm({ title }))) return;`. Tùy chọn: title,
 * message, confirmLabel, cancelLabel, danger (xem ConfirmDialog). Đóng hộp bằng cách khác là không.
 */
export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) {
    throw new Error('useConfirm phải dùng bên trong <ConfirmProvider>');
  }
  return confirm;
}
