-- V16__survey_clothing_categories.sql
--
-- Từ 04/12/2026 danh mục mẫu H&M có thêm quần áo (Mạnh chọn: mỗi danh mục tối đa 100 sản phẩm,
-- ml-service/scripts/build_hm_catalog.py). Khảo sát lần đầu chưa có đáp án nào dẫn tới quần áo, nên
-- khách mới không bao giờ được gợi ý quần áo theo khảo sát. Thêm:
--   1. Đáp án "Quần áo" cho câu loại đồ cần tìm (N1, F1; GN, GF khi tìm quà), đặt trước "Chưa biết".
--   2. Danh mục quần áo của từng dịp (Q2, G2 là câu NARROW: chọn "Quần áo" + "Đi làm" chỉ giữ áo sơ
--      mi, quần dài, váy...). Đồ lót, đồ ngủ không gắn dịp nào: chọn dịp thì nhóm quần áo bỏ chúng.
-- Danh mục chưa có sản phẩm (cửa hàng dùng bộ Tiki) chỉ không có hàng, khảo sát vẫn chạy.
-- Không sửa V11 vì Flyway kiểm tra checksum.

UPDATE survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('N1', 'F1', 'GN', 'GF')
SET o.display_order = 10
WHERE o.code = 'ANY';

INSERT INTO survey_option (question_id, code, label, display_order, next_question_id)
SELECT q.id, 'CLOTHES', 'Quần áo', 9, a.next_question_id
FROM survey_question q
JOIN survey_option a ON a.question_id = q.id AND a.code = 'ANY'
WHERE q.code IN ('N1', 'F1', 'GN', 'GF');

INSERT INTO survey_option_category (option_id, category_name)
SELECT o.id, CONCAT(m.category_name, CASE WHEN q.code IN ('N1', 'GN') THEN ' nam' ELSE ' nữ' END)
FROM survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('N1', 'F1', 'GN', 'GF')
JOIN (SELECT 'Áo thun' AS category_name
      UNION ALL SELECT 'Áo sơ mi'
      UNION ALL SELECT 'Áo len, áo nỉ'
      UNION ALL SELECT 'Áo khoác'
      UNION ALL SELECT 'Quần dài'
      UNION ALL SELECT 'Quần short'
      UNION ALL SELECT 'Đồ lót'
      UNION ALL SELECT 'Đồ bơi'
      UNION ALL SELECT 'Đồ ngủ') m
WHERE o.code = 'CLOTHES';

INSERT INTO survey_option_category (option_id, category_name)
SELECT o.id, m.category_name
FROM survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('F1', 'GF')
JOIN (SELECT 'Váy đầm nữ' AS category_name UNION ALL SELECT 'Chân váy nữ') m
WHERE o.code = 'CLOTHES';

-- Dịp sử dụng: mỗi dòng là 1 loại quần áo (không có đuôi giới tính), gắn cho cả nam và nữ; váy chỉ nữ.
INSERT INTO survey_option_category (option_id, category_name)
SELECT o.id, CONCAT(m.category_name, g.suffix)
FROM survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('Q2', 'G2')
JOIN (SELECT 'SCHOOL' AS code, 'Áo thun' AS category_name
      UNION ALL SELECT 'SCHOOL', 'Áo len, áo nỉ'
      UNION ALL SELECT 'SCHOOL', 'Quần dài'
      UNION ALL SELECT 'WORK', 'Áo sơ mi'
      UNION ALL SELECT 'WORK', 'Áo khoác'
      UNION ALL SELECT 'WORK', 'Quần dài'
      UNION ALL SELECT 'TRAVEL', 'Áo thun'
      UNION ALL SELECT 'TRAVEL', 'Áo khoác'
      UNION ALL SELECT 'TRAVEL', 'Quần short'
      UNION ALL SELECT 'TRAVEL', 'Đồ bơi'
      UNION ALL SELECT 'SPORT', 'Áo thun'
      UNION ALL SELECT 'SPORT', 'Quần short'
      UNION ALL SELECT 'OUTING', 'Áo thun'
      UNION ALL SELECT 'OUTING', 'Áo len, áo nỉ'
      UNION ALL SELECT 'OUTING', 'Áo khoác'
      UNION ALL SELECT 'OUTING', 'Quần dài'
      UNION ALL SELECT 'OUTING', 'Quần short'
      UNION ALL SELECT 'PARTY', 'Áo sơ mi'
      UNION ALL SELECT 'PARTY', 'Áo khoác') m ON m.code = o.code
JOIN (SELECT ' nam' AS suffix UNION ALL SELECT ' nữ') g;

INSERT INTO survey_option_category (option_id, category_name)
SELECT o.id, m.category_name
FROM survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('Q2', 'G2')
JOIN (SELECT 'WORK' AS code, 'Váy đầm nữ' AS category_name
      UNION ALL SELECT 'WORK', 'Chân váy nữ'
      UNION ALL SELECT 'OUTING', 'Váy đầm nữ'
      UNION ALL SELECT 'OUTING', 'Chân váy nữ'
      UNION ALL SELECT 'PARTY', 'Váy đầm nữ') m ON m.code = o.code;
