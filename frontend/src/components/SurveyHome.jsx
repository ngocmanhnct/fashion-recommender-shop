import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { useSurveyState } from '../hooks/useSurveyState';
import { evaluateSurvey } from '../services/surveyApi';
import Icon from './Icon';
import SurveyProfile from './SurveyProfile';

/**
 * Phần khảo sát ở trang chủ (US-23): chưa làm thì hiện thông báo mời làm ở góc màn hình (để sau
 * hoặc không hỏi lại), đã làm thì hiện khối "Gợi ý cho bạn" theo câu trả lời. Quản trị viên không thấy gì.
 */
function SurveyHome() {
  const { status, answers, loading, skip } = useSurveyState();
  if (loading || status === null) return null;
  if (status === 'NONE') return <SurveyInvite onSkip={skip} />;
  if (status === 'COMPLETED' && answers.length > 0) return <ForYou answers={answers} />;
  return null;
}

// "Để sau" chỉ ẩn thông báo trong phiên này (đóng tab mở lại là nhắc lại); "Không hỏi lại" ghi nhận
// bỏ qua khảo sát như trước (SKIPPED), không bao giờ nhắc nữa.
const LATER_KEY = 'fashionshop.survey-later';

function remindedLater() {
  try {
    return sessionStorage.getItem(LATER_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Lời mời làm khảo sát dạng thông báo tự hiện ở góc màn hình (không chiếm chỗ trong trang). Không
 * chặn thao tác khác trên trang, nên không phải hộp thoại bắt buộc.
 */
function SurveyInvite({ onSkip }) {
  const [hidden, setHidden] = useState(remindedLater);
  const titleId = useId();
  if (hidden) return null;

  const later = () => {
    try {
      sessionStorage.setItem(LATER_KEY, '1');
    } catch {
      /* sessionStorage bị chặn: chỉ ẩn đến lần tải trang sau. */
    }
    setHidden(true);
  };

  // Gắn thẳng vào body: khối cha có hiệu ứng transform (chuyển trang, hiện dần) làm position: fixed
  // bám theo khối cha thay vì màn hình.
  return createPortal(
    <aside className="survey-notice" role="dialog" aria-labelledby={titleId}>
      <span className="survey-notice-icon" aria-hidden="true">
        <Icon name="star" size={22} />
      </span>
      <div className="survey-notice-body">
        <p className="eyebrow">Khảo sát sở thích</p>
        <h2 id={titleId}>Bạn đang tìm gì?</h2>
        <p className="muted">
          Trả lời vài câu hỏi ngắn (khoảng 1 phút) để nhận gợi ý sản phẩm hợp với bạn.
        </p>
        <div className="survey-actions">
          <Link to="/survey" className="btn btn-primary">
            Bắt đầu
          </Link>
          <button type="button" className="btn btn-ghost" onClick={later}>
            Để sau
          </button>
          <button
            type="button"
            className="btn-link survey-notice-never"
            onClick={() => {
              setHidden(true);
              onSkip().catch(() => {
                /* Không ghi nhận được thì lần sau vẫn mời làm khảo sát. */
              });
            }}
          >
            Không hỏi lại
          </button>
        </div>
      </div>
      <button type="button" className="icon-btn survey-notice-close" onClick={later}>
        <Icon name="close" size={18} />
        <span className="visually-hidden">Đóng thông báo</span>
      </button>
    </aside>,
    document.body
  );
}

function ForYou({ answers }) {
  const { data, error, loading } = useApiData(JSON.stringify(answers), (key) =>
    evaluateSurvey(JSON.parse(key))
  );
  // Câu trả lời cũ không còn hợp lệ (cây câu hỏi đã đổi) thì mời làm lại thay vì báo lỗi.
  if (error) {
    return (
      <section className="product-section">
        <p className="muted">
          Khảo sát đã thay đổi. <Link to="/survey">Làm lại khảo sát</Link> để nhận gợi ý mới.
        </p>
      </section>
    );
  }
  return (
    <section className="product-section">
      <div className="section-header">
        <h2>Gợi ý cho bạn</h2>
        <Link to="/survey">Làm lại khảo sát ›</Link>
      </div>
      {loading ? (
        <p className="muted">Đang tải...</p>
      ) : (
        <SurveyProfile evaluation={data} heading="h3" placement="HOME" />
      )}
    </section>
  );
}

export default SurveyHome;
