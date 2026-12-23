import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ThemeSwitch from '../../src/components/ThemeSwitch';
import { THEME_KEY } from '../../src/services/theme';

const root = document.documentElement;
const themeSwitch = () => screen.getByRole('switch', { name: 'Giao diện tối' });

describe('ThemeSwitch', () => {
  afterEach(() => {
    delete root.dataset.theme;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('bấm thì đổi giao diện và nhớ lựa chọn, bấm lại thì về giao diện sáng', async () => {
    render(<ThemeSwitch />);
    expect(themeSwitch()).not.toBeChecked();
    await userEvent.click(themeSwitch());
    expect(themeSwitch()).toBeChecked();
    expect(root.dataset.theme).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    await userEvent.click(themeSwitch());
    expect(root.dataset.theme).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('hiện đúng giao diện đã đặt lúc tải trang', () => {
    root.dataset.theme = 'dark';
    render(<ThemeSwitch />);
    expect(themeSwitch()).toBeChecked();
  });

  it('tab khác đổi giao diện thì tab này đổi theo', () => {
    render(<ThemeSwitch />);
    localStorage.setItem(THEME_KEY, 'dark');
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY })));
    expect(themeSwitch()).toBeChecked();
  });

  it('máy đổi sáng/tối: chỉ đổi theo khi khách chưa tự chọn', () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    vi.stubGlobal('matchMedia', () => media);
    render(<ThemeSwitch />);
    act(() => media.dispatchEvent(new Event('change')));
    expect(themeSwitch()).toBeChecked();
    localStorage.setItem(THEME_KEY, 'light');
    act(() => media.dispatchEvent(new Event('change')));
    expect(themeSwitch()).not.toBeChecked();
  });

  it('localStorage bị chặn thì vẫn đổi được giao diện', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bị chặn');
    });
    render(<ThemeSwitch />);
    await userEvent.click(themeSwitch());
    expect(root.dataset.theme).toBe('dark');
  });
});
