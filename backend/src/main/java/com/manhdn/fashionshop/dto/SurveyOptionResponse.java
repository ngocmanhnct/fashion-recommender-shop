package com.manhdn.fashionshop.dto;

/**
 * Một đáp án của câu hỏi khảo sát.
 *
 * @param code mã đáp án
 * @param label nội dung hiển thị
 * @param nextQuestionCode mã câu hỏi tiếp theo khi chọn đáp án này; null = kết thúc khảo sát
 * @param detailQuestionCode mã câu hỏi chi tiết của đáp án, hỏi ngay sau câu hiện tại (trước câu
 *     tiếp theo), mỗi câu chi tiết tối đa 1 lần; null = không có
 */
public record SurveyOptionResponse(
    String code, String label, String nextQuestionCode, String detailQuestionCode) {}
