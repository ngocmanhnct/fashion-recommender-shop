import { Link } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { useSurveyState } from '../hooks/useSurveyState';
import { evaluateSurvey } from '../services/surveyApi';
import SurveyProfile from './SurveyProfile';

/**
 * Phần khảo sát ở trang chủ (US-23): đã làm thì hiện khối "Gợi ý cho bạn" theo câu trả lời. Lời
 * mời làm khảo sát là thông báo nổi riêng (SurveyNotice, đặt trong Layout).
 */
function SurveyHome() {
  const { status, answers, loading } = useSurveyState();
  if (loading || status === null) return null;
  if (status === 'COMPLETED' && answers.length > 0) return <ForYou answers={answers} />;
  return null;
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
