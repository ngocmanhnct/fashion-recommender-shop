import { useCallback, useState } from 'react';
import Toast from '../components/Toast';
import { ToastContext } from './toastContext';

/**
 * Giữ thông báo "đã làm xong" ở góc phải trên. Mỗi lúc chỉ có 1 thông báo, cái mới thay cái cũ;
 * nằm ngoài các trang nên chuyển trang vẫn còn. Phải đặt trong router vì thông báo có thể có liên kết.
 */
function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, link) => {
    // id làm key: báo lại đúng câu cũ vẫn hiện như thông báo mới.
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, message, link }));
  }, []);
  const close = useCallback(() => setToast((prev) => prev && { ...prev, message: null }), []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {toast?.message && (
        <Toast key={toast.id} message={toast.message} link={toast.link} onClose={close} />
      )}
    </ToastContext.Provider>
  );
}

export default ToastProvider;
