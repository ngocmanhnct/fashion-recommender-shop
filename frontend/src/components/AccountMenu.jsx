import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import Icon from './Icon';

/**
 * Lời chào trên thanh trên cùng (màn hình rộng), bấm vào thì mở bảng nhỏ: hồ sơ, yêu thích, ưu
 * đãi, sổ địa chỉ, đăng xuất. Esc, bấm ra ngoài hay chuyển trang thì đóng.
 */
function AccountMenu({ user, onLogout }) {
  const location = useLocation();
  // Bảng đang mở gắn với lượt chuyển trang lúc mở: sang trang khác là tự đóng.
  const [openedFor, setOpenedFor] = useState(null);
  const isOpen = openedFor === location.key;
  const panelId = useId();
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const close = () => setOpenedFor(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpenedFor(null);
    };
    document.addEventListener('pointerdown', handlePointer);
    return () => document.removeEventListener('pointerdown', handlePointer);
  }, [isOpen]);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape' && isOpen) {
      buttonRef.current?.focus();
      close();
    }
  };

  // Đóng bảng và đưa con trỏ về lời chào trước khi hỏi: chọn "Không" thì con trỏ quay lại đúng đó.
  const handleLogout = () => {
    buttonRef.current?.focus();
    close();
    onLogout();
  };

  return (
    <div className="account-menu" ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        type="button"
        className={isOpen ? 'icon-link account-toggle is-open' : 'icon-link account-toggle'}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setOpenedFor(isOpen ? null : location.key)}
        ref={buttonRef}
      >
        <Icon name="user" />
        <span className="account-greeting">Xin chào, {user.fullName}</span>
        <Icon name="chevron" size={14} className="account-chevron" />
      </button>
      <ul id={panelId} className="account-panel" hidden={!isOpen}>
        <li>
          <Link to="/profile" onClick={close}>
            <Icon name="user" size={18} />
            Hồ sơ
          </Link>
        </li>
        {user.role === 'CUSTOMER' && (
          <>
            <li>
              <Link to="/wishlist" onClick={close}>
                <Icon name="heart" size={18} />
                Yêu thích
              </Link>
            </li>
            <li>
              <Link to="/offers" onClick={close}>
                <Icon name="ticket" size={18} />
                Ưu đãi
              </Link>
            </li>
            <li>
              <Link to="/addresses" onClick={close}>
                <Icon name="pin" size={18} />
                Sổ địa chỉ
              </Link>
            </li>
          </>
        )}
        <li>
          <button type="button" onClick={handleLogout}>
            <Icon name="logout" size={18} />
            Đăng xuất
          </button>
        </li>
      </ul>
    </div>
  );
}

export default AccountMenu;
