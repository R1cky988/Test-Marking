package com.example.testmarking.adapter.rest.dtos.request;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.util.UUID;

/** Take points off a student's current score because of a violation: the new score is the current score minus points. */
public record PenaltyRequest(
        @JsonProperty("student_id") UUID studentId,
        @JsonProperty("points") BigDecimal points
) {
}
