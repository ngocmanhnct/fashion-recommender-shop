import { createContext } from 'react';

// Tách riêng khỏi ConfirmProvider.jsx: file component chỉ nên export component (react-refresh).
export const ConfirmContext = createContext(null);
