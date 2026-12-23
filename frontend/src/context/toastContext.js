import { createContext } from 'react';

// Tách riêng khỏi ToastProvider.jsx: file component chỉ nên export component (react-refresh).
export const ToastContext = createContext(null);
