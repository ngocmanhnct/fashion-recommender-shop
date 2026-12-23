import { useContext } from 'react';
import { ToastContext } from '../context/toastContext';

/**
 * Trả về hàm showToast(message, link) báo một thao tác vừa xong ở góc phải trên, xem ToastProvider.
 * link (không bắt buộc): { to, label }. Lỗi thì không dùng hàm này, hiện ngay cạnh chỗ thao tác.
 */
export function useToast() {
  const showToast = useContext(ToastContext);
  if (!showToast) {
    throw new Error('useToast phải dùng bên trong <ToastProvider>');
  }
  return showToast;
}
