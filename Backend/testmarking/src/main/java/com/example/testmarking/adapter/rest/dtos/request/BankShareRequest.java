package com.example.testmarking.adapter.rest.dtos.request;

import com.fasterxml.jackson.annotation.JsonProperty;

/** Share a question bank with the person who owns this e-mail address. */
public record BankShareRequest(@JsonProperty("email") String email) {
}
