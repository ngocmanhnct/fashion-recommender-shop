import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useSurveyState } from '../hooks/useSurveyState';
import { groupPhotoUrls } from '../services/groupPhotos';
import Icon from './Icon';

// "Để sau", nút đóng, phím Esc và bấm ra ngoài chỉ ẩn thông báo trong phiên này (đóng trình duyệt mở
// lại là nhắc lại); "Không hỏi lại" ghi nhận bỏ qua khảo sát (SKIPPED), không bao giờ nhắc nữa.
const LATER_KEY = 'fashionshop.survey-later';

// 3 ảnh thật minh họa ở bên trái khung: ảnh lớn của 3 nhóm khác nhau.
const PHOTOS = ['vay', 'ao', 'tui'].map((key) => groupPhotoUrls(key)[0]).filter(Boolean);

const BENEFITS = [
  'Gợi ý đúng loại đồ, đúng giới tính bạn cần',
  'Sản phẩm trong tầm giá bạn chọn',
  'Bỏ qua hay làm lại lúc nào cũng được',
];

function remindedLater() {
  try {
    return sessionStorage.getItem(LATER_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberLater() {
  try {
    sessionStorage.setItem(LATER_KEY, '1');
  } catch {
    /* sessionStorage bị chặn: chỉ ẩn đến lần tải trang sau. */
  }
}

/**
 * Thông báo mời làm khảo sát sở thích (US-23): khung lớn giữa màn hình trên nền tối, tự hiện khi
 * khách chưa làm khảo sát (hoặc mới chỉ tìm quà cho người khác) vào trang chủ hay trang sản phẩm.
 * Quản trị viên và khách đã làm/đã bỏ qua không thấy. Nút "Khảo sát sở thích" trên menu vẫn giữ.
 */
function SurveyNotice() {
  const { status, skip } = useSurveyState();
  const [hidden, setHidden] = useState(remindedLater);
  // GIFT: khách mới tìm quà cho người khác, chưa có sở thích của chính mình nên vẫn mời.
  const open = !hidden && (status === 'NONE' || status === 'GIFT');

  const later = useCallback(() => {
    rememberLater();
    setHidden(true);
  }, []);

  if (!open) return null;
  // Gắn thẳng vào body: khối cha có hiệu ứng transform (chuyển trang, hiện dần) làm position: fixed
  // bám theo khối cha thay vì màn hình.
  return createPortal(
    <NoticeDialog
      onLater={later}
      onNever={() => {
        setHidden(true);
        skip().catch(() => {
          /* Không ghi nhận được thì lần sau vẫn mời làm khảo sát. */
        });
      }}
    />,
    document.body
  );
}

function NoticeDialog({ onLater, onNever }) {
  const titleId = useId();
  const textId = useId();
  const startRef = useRef(null);

  // Mở thì đưa con trỏ bàn phím vào nút chính, khóa cuộn trang phía sau, Esc để đóng.
  useEffect(() => {
    startRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape') onLater();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [onLater]);

  return (
    <div
      className="survey-notice-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onLater();
      }}
    >
      <div
        className="survey-notice"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
      >
        <div className="survey-notice-photos" aria-hidden="true">
          {PHOTOS.map((url) => (
            <img key={url} src={url} alt="" />
          ))}
        </div>
        <div className="survey-notice-body">
          <p className="survey-notice-tag">
            <Icon name="star" size={16} />
            Khảo sát sở thích · khoảng 1 phút
          </p>
          <h2 id={titleId}>Cho chúng mình biết gu của bạn</h2>
          <p id={textId} className="muted">
            Trả lời vài câu hỏi ngắn, cửa hàng sẽ gợi ý ngay những món hợp với bạn ở trang chủ.
          </p>
          <ul className="survey-notice-benefits">
            {BENEFITS.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <div className="survey-notice-actions">
            <Link
              ref={startRef}
              to="/survey"
              className="btn btn-primary survey-notice-start"
              onClick={rememberLater}
            >
              Làm khảo sát ngay
              <Icon name="arrow" size={18} />
            </Link>
            <button type="button" className="btn btn-ghost" onClick={onLater}>
              Để sau
            </button>
          </div>
          <button type="button" className="btn-link survey-notice-never" onClick={onNever}>
            Không hỏi lại
          </button>
        </div>
        <button type="button" className="icon-btn survey-notice-close" onClick={onLater}>
          <Icon name="close" size={18} />
          <span className="visually-hidden">Đóng thông báo</span>
        </button>
      </div>
    </div>
  );
}

export default SurveyNotice;
