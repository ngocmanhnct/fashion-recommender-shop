/**
 * Câu đầu trong mô tả nhóm của ml-service, tức ý nghĩa của nhóm (vd "Mua đều đặn, chi tiêu khá.").
 * Phần sau câu đầu nhắc lại số liệu lúc huấn luyện, dễ lệch với số liệu tính lại hôm nay ở các ô
 * R, F, M, nên trang quản trị chỉ hiện câu đầu.
 */
export function segmentMeaning(description) {
  if (!description) return '';
  const match = /^.*?[.!?](?=\s|$)/.exec(description.trim());
  return match ? match[0] : description.trim();
}
