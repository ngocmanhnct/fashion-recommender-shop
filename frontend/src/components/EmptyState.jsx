import Icon from './Icon';

/**
 * Khối báo "chưa có gì" hoặc báo kết quả ở giữa trang: biểu tượng trong vòng tròn tím nhạt, nội dung
 * (tiêu đề, lời giải thích, nút) truyền qua children.
 */
function EmptyState({ icon, children }) {
  return (
    <div className="empty-state">
      <span className="empty-state-icon">
        <Icon name={icon} size={34} />
      </span>
      {children}
    </div>
  );
}

export default EmptyState;
