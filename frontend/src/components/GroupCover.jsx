import ProductArt from './ProductArt';
import ProductImage from './ProductImage';
import { groupPhotoUrls } from '../services/groupPhotos';

/**
 * Ảnh đại diện của 1 thẻ nhóm danh mục: 3 ảnh sản phẩm thật ghép kiểu bento (1 ảnh lớn bên trái, 2
 * ảnh nhỏ bên phải). Nhóm chưa có ảnh thì hiện hình vẽ SVG như trước; 1 ảnh tải lỗi thì ô đó về ảnh
 * minh họa theo danh mục (ProductImage).
 */
function GroupCover({ groupKey, categoryName, artId }) {
  const urls = groupPhotoUrls(groupKey);
  if (urls.length === 0) {
    return <ProductArt productId={artId} categoryName={categoryName} />;
  }
  return (
    <div className="group-cover" aria-hidden="true">
      {urls.map((url, index) => (
        <ProductImage key={url} src={url} productId={artId + index} categoryName={categoryName} />
      ))}
    </div>
  );
}

export default GroupCover;
