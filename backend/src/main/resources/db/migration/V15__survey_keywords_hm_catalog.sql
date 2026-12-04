-- V15__survey_keywords_hm_catalog.sql
--
-- Từ 04/12/2026 danh mục sản phẩm mẫu lấy từ dữ liệu H&M (seed/hm-catalog.json) thay cho Tiki: tên
-- và mô tả sản phẩm là tiếng Anh, nên từ khóa tiếng Việt của câu gu (AM, AF) và câu dịp (Q2, G2)
-- không còn khớp chữ nào trong khối TF-IDF của vector sản phẩm. Thêm từ khóa tiếng Anh có trong tên,
-- mô tả sản phẩm H&M (đã đếm trên hm-catalog.json), giữ từ khóa tiếng Việt cũ để cửa hàng nào còn
-- dùng bộ Tiki vẫn khớp. Danh mục nối với đáp án không đổi: các danh mục H&M không có (Balo laptop,
-- Vali, Khẩu trang...) chỉ không có sản phẩm, đáp án nào cũng còn ít nhất 1 danh mục có hàng.
-- Không sửa V11 vì Flyway kiểm tra checksum.

UPDATE survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('AM', 'AF')
SET o.keywords = CONCAT(o.keywords, ' ', CASE o.code
        WHEN 'ELEGANT' THEN 'leather pointed loafers block heel'
        WHEN 'SPORTY' THEN 'trainers mesh'
        WHEN 'STREET' THEN 'chunky platform patterned'
        WHEN 'BASIC' THEN 'basic plain cotton'
        WHEN 'CLASSIC' THEN 'leather suede chelsea'
        WHEN 'FEMININE' THEN 'bow lace satin frill'
        WHEN 'LUXURY' THEN 'glittery rhinestones metal satin'
    END)
WHERE o.code IN ('ELEGANT', 'SPORTY', 'STREET', 'BASIC', 'CLASSIC', 'FEMININE', 'LUXURY');

UPDATE survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('Q2', 'G2')
SET o.keywords = CONCAT(o.keywords, ' ', CASE o.code
        WHEN 'SCHOOL' THEN 'backpack canvas cotton'
        WHEN 'WORK' THEN 'leather pointed loafers block'
        WHEN 'TRAVEL' THEN 'weekend backpack canvas'
        WHEN 'SPORT' THEN 'trainers mesh'
        WHEN 'OUTING' THEN 'canvas cotton patterned'
        WHEN 'PARTY' THEN 'satin glittery heel rhinestones'
    END)
WHERE o.code IN ('SCHOOL', 'WORK', 'TRAVEL', 'SPORT', 'OUTING', 'PARTY');
