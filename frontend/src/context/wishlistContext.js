import { createContext } from 'react';

// Tách riêng khỏi WishlistProvider.jsx: file component chỉ nên export component (react-refresh).
export const WishlistContext = createContext(null);
