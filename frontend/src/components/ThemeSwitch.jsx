import { useTheme } from '../hooks/useTheme';

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Công tắc giao diện sáng/tối: núm trượt che 1 trong 2 biểu tượng, để lộ mặt trời khi đang sáng, mặt
 * trăng khi đang tối. Dựa trên mẫu của andrew-demchenk0 ở Uiverse.io (giấy phép MIT), đổi sang tông tím.
 */
function ThemeSwitch({ className = '' }) {
  const { theme, setTheme } = useTheme();
  return (
    <label className={`theme-switch ${className}`} title="Đổi giao diện sáng, tối">
      <input
        type="checkbox"
        role="switch"
        aria-label="Giao diện tối"
        checked={theme === 'dark'}
        onChange={(event) => setTheme(event.target.checked ? 'dark' : 'light')}
      />
      <span className="theme-switch-track" aria-hidden="true">
        <svg className="theme-switch-moon" viewBox="0 0 24 24">
          <path d="M20.5 14.2A8.8 8.8 0 0 1 9.8 3.5a8.8 8.8 0 1 0 10.7 10.7Z" />
        </svg>
        <svg className="theme-switch-sun" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="4.6" />
          {RAYS.map((angle) => (
            <path key={angle} d="M12 2v2.6" transform={`rotate(${angle} 12 12)`} />
          ))}
        </svg>
        <span className="theme-switch-knob" />
      </span>
    </label>
  );
}

export default ThemeSwitch;
