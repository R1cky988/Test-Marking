package com.example.testmarking.adapter.rest.dtos.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.LocalDate;
import java.util.UUID;

/**
 * access: "OWNER" (created by the caller, may change and share it) or "SHARED" (shared with the caller: read only, and may be
 * used to build an exam). owner is who created it. shared_count: how many people it is shared with (only the owner sees it, else 0).
 */
public record QuestionBankResponse(
        @JsonProperty("id") UUID id,
        @JsonProperty("name") String name,
        @JsonProperty("subject") String subject,
        @JsonProperty("description") String description,
        @JsonProperty("items_count") int itemsCount,
        @JsonProperty("difficulty_counts") DifficultyCountsResponse difficultyCounts,
        @JsonProperty("created_at") LocalDate createdAt,
        @JsonProperty("updated_at") LocalDate updatedAt,
        @JsonProperty("access") String access,
        @JsonProperty("owner") PersonResponse owner,
        @JsonProperty("shared_count") int sharedCount
) {
}
