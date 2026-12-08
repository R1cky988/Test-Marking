package com.example.testmarking.adapter.rest.dtos.response;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.LocalDate;
import java.util.UUID;

/** A person a question bank is shared with. Only the bank's owner gets this list, so the e-mail may be shown. */
public record BankShareResponse(
        @JsonProperty("user_id") UUID userId,
        @JsonProperty("name") String name,
        @JsonProperty("email") String email,
        @JsonProperty("avatar_url") String avatarUrl,
        @JsonProperty("shared_at") LocalDate sharedAt
) {
}
