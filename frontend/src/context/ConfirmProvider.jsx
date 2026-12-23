import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import ConfirmDialog from '../components/ConfirmDialog';
import { ConfirmContext } from './confirmContext';

/**
 * Giữ hộp hỏi lại dùng chung cho mọi trang, thay window.confirm. Mỗi lúc chỉ có 1 câu hỏi. Phải đặt
 * trong router: chuyển trang (vd bấm nút Quay lại) khi hộp đang mở thì coi như trả lời không.
 */
function ConfirmProvider({ children }) {
  const { key: locationKey } = useLocation();
  const [question, setQuestion] = useState(null);
  const resolveRef = useRef(null);

  const answer = useCallback((accepted) => {
    resolveRef.current?.(accepted);
    resolveRef.current = null;
    setQuestion(null);
  }, []);

  const confirm = useCallback((options) => {
    resolveRef.current?.(false);
    return new Promise((resolve) => {
      resolveRef.current = resolve;
      setQuestion(options);
    });
  }, []);

  useEffect(() => () => answer(false), [locationKey, answer]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {question && <ConfirmDialog {...question} onAnswer={answer} />}
    </ConfirmContext.Provider>
  );
}

export default ConfirmProvider;
