package com.example.testmarking.adapter.rest.dtos.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;


/** One paper in the list: who, which version, how many right, the score; a violation is shown at the end. */
public record ExamResultRowResponse(
        @JsonProperty("id") UUID id,
        @JsonProperty("student_id") UUID studentId,
        @JsonProperty("student_code") String studentCode,
        @JsonProperty("full_name") String fullName,
        @JsonProperty("test_code") String testCode,
        @JsonProperty("class_name") String className,
        @JsonProperty("total_correct") Integer totalCorrect,
        @JsonProperty("total_questions") Integer totalQuestions,
        @JsonProperty("total_score") BigDecimal totalScore,
        @JsonProperty("is_violation") boolean violation,
        @JsonProperty("violation_reason") String violationReason,
        @JsonProperty("has_image") boolean hasImage,
        @JsonProperty("source") String source,
        @JsonProperty("status") String status,
        @JsonProperty("submitted_at") OffsetDateTime submittedAt,
        /** when the system marked the paper */
        @JsonProperty("graded_at") OffsetDateTime gradedAt,
        /** ONLINE: when the phone's answers reached the server */
        @JsonProperty("synced_at") OffsetDateTime syncedAt,
        /** ONLINE: when the student handed in, by the phone's clock (differs from synced_at when he was offline) */
        @JsonProperty("client_submitted_at") OffsetDateTime clientSubmittedAt,
        /** the marks before the teacher took points off (equals total_score when none were) */
        @JsonProperty("raw_score") BigDecimal rawScore,
        /** points the teacher took off for a violation, 0 when none */
        @JsonProperty("penalty_points") BigDecimal penaltyPoints
) {
}
