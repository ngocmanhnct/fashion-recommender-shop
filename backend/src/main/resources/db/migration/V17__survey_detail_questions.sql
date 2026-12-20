-- V17__survey_detail_questions.sql
--
-- Khảo sát đi sâu theo từng loại đồ (Mạnh, 21/12/2026: cây cũ chỉ rẽ nhánh ở 3 chỗ, "đang là một
-- bộ"). Sau câu loại đồ cần tìm cho bản thân (N1, F1), mỗi loại đã chọn có thể kéo theo câu hỏi chi
-- tiết riêng của loại đó, hỏi ngay sau câu loại đồ, theo thứ tự đã chọn, mỗi câu chi tiết hỏi tối đa
-- 1 lần; hỏi xong các câu chi tiết mới sang câu tiếp theo như cũ (gu ăn mặc AM, AF).
--
--   1. survey_option.detail_question_id: câu chi tiết của đáp án (NULL = không có).
--   2. Câu chi tiết:
--        NC, FC  loại quần áo nam / nữ (chọn tối đa 3, NARROW: nhóm quần áo chỉ giữ loại đã chọn),
--                rồi CF dáng mặc (ôm, vừa, rộng): từ khóa fit trong mô tả H&M.
--        SM      chất liệu giày (giày nam; giày thể thao nữ): da, da lộn, vải, lưới; từ khóa.
--        SF      kiểu đế giày nữ (bằng, gót vuông, gót cao, đế dày): từ khóa.
--        BS      cỡ túi, balo (nhỏ, vừa, lớn): từ khóa.
--      Mỗi câu có đáp án "không quan trọng" / "chưa chắc" không đổi hồ sơ.
--   Từ khóa tiếng Anh đã đếm trên seed/hm-catalog.json (vd "slim" 129, "relaxed" 48 món quần áo;
--   "heel" 333, "block" 65 giày nữ; "small" 122, "shopper" 92 túi).
-- Nhánh tìm quà (GN, GF) giữ nguyên. Không sửa V11, V16 vì Flyway kiểm tra checksum.

ALTER TABLE survey_option
    ADD COLUMN detail_question_id BIGINT UNSIGNED NULL AFTER next_question_id,
    ADD CONSTRAINT fk_survey_option_detail FOREIGN KEY (detail_question_id)
        REFERENCES survey_question(id);

INSERT INTO survey_question (code, content, hint, answer_type, max_choices, category_mode) VALUES
    ('NC', 'Bạn cần loại quần áo nào?', 'Chọn tối đa 3 loại', 'MULTIPLE', 3, 'NARROW'),
    ('FC', 'Bạn cần loại quần áo nào?', 'Chọn tối đa 3 loại', 'MULTIPLE', 3, 'NARROW'),
    ('CF', 'Bạn thích quần áo mặc thế nào?', NULL, 'SINGLE', 1, 'ADD'),
    ('SM', 'Bạn thích giày chất liệu gì?', NULL, 'SINGLE', 1, 'ADD'),
    ('SF', 'Bạn thích kiểu đế giày nào?', NULL, 'SINGLE', 1, 'ADD'),
    ('BS', 'Bạn cần túi, balo cỡ nào?', NULL, 'SINGLE', 1, 'ADD');

-- NC, FC: loại quần áo. Đi tiếp CF (dáng mặc), trừ "chưa chắc" vẫn đi CF.
INSERT INTO survey_option (question_id, code, label, display_order)
SELECT q.id, v.code, v.label, v.ord
FROM survey_question q
JOIN (SELECT 'NC' AS q, 'TSHIRT' AS code, 'Áo thun' AS label, 1 AS ord
      UNION ALL SELECT 'NC', 'SHIRT', 'Áo sơ mi', 2
      UNION ALL SELECT 'NC', 'KNIT', 'Áo len, áo nỉ', 3
      UNION ALL SELECT 'NC', 'JACKET', 'Áo khoác', 4
      UNION ALL SELECT 'NC', 'TROUSERS', 'Quần dài', 5
      UNION ALL SELECT 'NC', 'SHORTS', 'Quần short', 6
      UNION ALL SELECT 'NC', 'SWIM', 'Đồ bơi', 7
      UNION ALL SELECT 'NC', 'HOME', 'Đồ lót, đồ ngủ', 8
      UNION ALL SELECT 'NC', 'ANY', 'Chưa chắc, gợi ý giúp mình', 9
      UNION ALL SELECT 'FC', 'TSHIRT', 'Áo thun', 1
      UNION ALL SELECT 'FC', 'SHIRT', 'Áo sơ mi', 2
      UNION ALL SELECT 'FC', 'KNIT', 'Áo len, áo nỉ', 3
      UNION ALL SELECT 'FC', 'JACKET', 'Áo khoác', 4
      UNION ALL SELECT 'FC', 'TROUSERS', 'Quần dài', 5
      UNION ALL SELECT 'FC', 'SHORTS', 'Quần short', 6
      UNION ALL SELECT 'FC', 'DRESS', 'Váy đầm', 7
      UNION ALL SELECT 'FC', 'SKIRT', 'Chân váy', 8
      UNION ALL SELECT 'FC', 'SWIM', 'Đồ bơi', 9
      UNION ALL SELECT 'FC', 'HOME', 'Đồ lót, đồ ngủ', 10
      UNION ALL SELECT 'FC', 'ANY', 'Chưa chắc, gợi ý giúp mình', 11) v ON v.q = q.code;

INSERT INTO survey_option_category (option_id, category_name)
SELECT o.id, CONCAT(m.category_name, CASE q.code WHEN 'NC' THEN ' nam' ELSE ' nữ' END)
FROM survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('NC', 'FC')
JOIN (SELECT 'TSHIRT' AS code, 'Áo thun' AS category_name
      UNION ALL SELECT 'SHIRT', 'Áo sơ mi'
      UNION ALL SELECT 'KNIT', 'Áo len, áo nỉ'
      UNION ALL SELECT 'JACKET', 'Áo khoác'
      UNION ALL SELECT 'TROUSERS', 'Quần dài'
      UNION ALL SELECT 'SHORTS', 'Quần short'
      UNION ALL SELECT 'SWIM', 'Đồ bơi'
      UNION ALL SELECT 'HOME', 'Đồ lót'
      UNION ALL SELECT 'HOME', 'Đồ ngủ') m ON m.code = o.code;

INSERT INTO survey_option_category (option_id, category_name)
SELECT o.id, m.category_name
FROM survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code = 'FC'
JOIN (SELECT 'DRESS' AS code, 'Váy đầm nữ' AS category_name
      UNION ALL SELECT 'SKIRT', 'Chân váy nữ') m ON m.code = o.code;

-- CF, SM, SF, BS: chỉ đóng góp từ khóa.
INSERT INTO survey_option (question_id, code, label, display_order, keywords)
SELECT q.id, v.code, v.label, v.ord, v.keywords
FROM survey_question q
JOIN (SELECT 'CF' AS q, 'SLIM' AS code, 'Ôm gọn người' AS label, 1 AS ord,
             'ôm slim fitted skinny' AS keywords
      UNION ALL SELECT 'CF', 'REGULAR', 'Vừa vặn, dễ mặc', 2, 'vừa regular straight'
      UNION ALL SELECT 'CF', 'RELAXED', 'Rộng rãi, thoải mái', 3, 'rộng relaxed oversized loose wide'
      UNION ALL SELECT 'CF', 'ANY', 'Không quan trọng', 4, NULL
      UNION ALL SELECT 'SM', 'LEATHER', 'Da', 1, 'da leather'
      UNION ALL SELECT 'SM', 'SUEDE', 'Da lộn', 2, 'da lộn suede'
      UNION ALL SELECT 'SM', 'CANVAS', 'Vải canvas', 3, 'vải canvas cotton'
      UNION ALL SELECT 'SM', 'MESH', 'Lưới thoáng khí', 4, 'lưới thoáng khí mesh'
      UNION ALL SELECT 'SM', 'ANY', 'Không quan trọng', 5, NULL
      UNION ALL SELECT 'SF', 'FLAT', 'Đế bằng, êm chân', 1, 'đế bằng flat trainers ballet'
      UNION ALL SELECT 'SF', 'BLOCK', 'Gót vuông, gót thấp', 2, 'gót vuông block heel'
      UNION ALL SELECT 'SF', 'HIGH', 'Gót cao', 3, 'gót cao heels pointed'
      UNION ALL SELECT 'SF', 'PLATFORM', 'Đế dày, cá tính', 4, 'đế dày chunky platform'
      UNION ALL SELECT 'SF', 'ANY', 'Không quan trọng', 5, NULL
      UNION ALL SELECT 'BS', 'SMALL', 'Nhỏ gọn', 1, 'nhỏ small mini'
      UNION ALL SELECT 'BS', 'MEDIUM', 'Vừa, dùng hằng ngày', 2, 'shoulder crossbody'
      UNION ALL SELECT 'BS', 'LARGE', 'Lớn, đựng laptop hay nhiều đồ', 3, 'lớn large shopper laptop'
      UNION ALL SELECT 'BS', 'ANY', 'Không quan trọng', 4, NULL) v ON v.q = q.code;

-- Loại quần áo đi tiếp câu dáng mặc; các câu chi tiết khác kết thúc nhánh chi tiết (NULL).
UPDATE survey_option o
JOIN survey_question q ON q.id = o.question_id AND q.code IN ('NC', 'FC')
JOIN survey_question n ON n.code = 'CF'
SET o.next_question_id = n.id;

-- Gắn câu chi tiết vào đáp án loại đồ cho bản thân.
UPDATE survey_option o
JOIN survey_question q ON q.id = o.question_id
JOIN survey_question d ON d.code = CASE
        WHEN q.code = 'N1' AND o.code = 'CLOTHES' THEN 'NC'
        WHEN q.code = 'F1' AND o.code = 'CLOTHES' THEN 'FC'
        WHEN q.code = 'N1' AND o.code IN ('FORMAL', 'SNEAKER', 'BOOTS', 'SANDAL') THEN 'SM'
        WHEN q.code = 'F1' AND o.code = 'SNEAKER' THEN 'SM'
        WHEN q.code = 'F1' AND o.code IN ('HEELS', 'SANDAL', 'BOOTS') THEN 'SF'
        WHEN q.code IN ('N1', 'F1') AND o.code IN ('BAG', 'BACKPACK') THEN 'BS'
    END
SET o.detail_question_id = d.id;
