import createError from "@fastify/error";

export const HillzErr = {
	ORIGIN_ERROR: createError("ORIGIN_ERROR", "Request refused: %s", 403),
	UNEXPECTED_STATE: createError(
		"UNEXPECTED_STATE",
		"Something went wrong. please try again.",
		500
	),
	// Gemini Service Errors
	GEMINI_API_KEY_MISSING: createError(
		"GEMINI_API_KEY_MISSING",
		"GEMINI_API_KEY environment variable is required or must be provided in options",
		500
	),
	GEMINI_API_ERROR: createError(
		"GEMINI_API_ERROR",
		"Gemini API request failed: %s",
		500
	),

	// Agent Factory Errors
	AGENT_UNAVAILABLE: createError(
		"AGENT_UNAVAILABLE",
		"Agent '%s' is not available: %s",
		503
	),

	// Chat Service Errors
	CHAT_AGENT_UNAVAILABLE: createError(
		"CHAT_AGENT_UNAVAILABLE",
		"Chat assistant is temporarily unavailable",
		503
	),
	CHAT_REQUEST_FAILED: createError(
		"CHAT_REQUEST_FAILED",
		"Chat request processing failed",
		500
	),
	AI_NO_RESPONSE: createError(
		"AI_NO_RESPONSE",
		"AI service returned no response",
		502
	),
	AI_INVALID_RESPONSE: createError(
		"AI_INVALID_RESPONSE",
		"AI service returned invalid response format",
		502
	),

	//NOT FOUND
	STORE_INVENTORY_NOT_FOUND: createError(
		"STORE_INVENTORY_NOT_FOUND",
		"Store inventory data not available. Inventory may be updating or not yet configured.",
		404
	),

	STORE_INFO_NOT_FOUND: createError(
		"STORE_INFO_NOT_FOUND",
		"Store information not found. Profile may not be set up yet.",
		404
	),

	// Data Fetching Errors
	FETCH_ERROR: createError("FETCH_ERROR", "Failed to fetch data: %s", 502),
	FETCH_TIMEOUT: createError("FETCH_TIMEOUT", "Request timed out: %s", 504),
	FETCH_NOT_FOUND: createError(
		"FETCH_NOT_FOUND",
		"Resource not found: %s",
		404
	),
	FETCH_SERVER_ERROR: createError(
		"FETCH_SERVER_ERROR",
		"External server error: %s",
		502
	),
} as const;
