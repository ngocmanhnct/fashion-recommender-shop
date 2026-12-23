import { useSyncExternalStore } from 'react';
import { getTheme, setTheme, subscribeTheme } from '../services/theme';

/** Giao diện đang dùng ('light' hoặc 'dark') và hàm đổi giao diện. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  return { theme, setTheme };
}
