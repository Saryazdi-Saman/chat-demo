import { FastifyBaseLogger, FastifyInstance } from "fastify";
import fastifyPlugin from "fastify-plugin";

import { Cache } from "./cache-manager.js";
import { DatabaseManager, Message, NewMessage } from "./database.js";

/**
 * This class should implement a memory for the llm so that it can continue a conversation
 * It should hold the following methods:
 * 	- generate id: create a unique id per chat session
 *  - getHistory: gets chat history for an id
 *  - addMessage: will concat the current message history with the new ones
 *  - updateContext: Adds context to a session. a context includes summary of the chat and the car suggestions.
 */

export class MemoryManager {
	private cache;
	private db;
	private logger?;
	private TTL: number = 1 * 60 * 60; // one hour

	constructor(cache: Cache, db: DatabaseManager, logger?: FastifyBaseLogger) {
		this.cache = cache;
		this.db = db;
		this.logger = logger;
	}

	async createNewSession(storeDomain: string, storeId: string) {
		const sessionId = await this.db.createNewSession(storeDomain, storeId);

		if (sessionId) {
			this.cache
				.set(
					this.constructCacheKey(storeDomain, String(sessionId)),
					"[]",
					this.TTL
				)
				.catch((err) => {
					this.logger?.warn({
						service: "MemoryManager",
						method: "addMessage",
						message: "Failed to write to update cache.",
						error: err instanceof Error ? err.message : err,
					});
				});
		}
		return sessionId;
	}

	async getChatHistory(storeDomain: string, sessionId: number) {
		const key = this.constructCacheKey(storeDomain, String(sessionId));

		const cachedHistory = await this.cache.get(key);

		if (cachedHistory && !cachedHistory.isExpired) {
			this.logger?.info({
				service: "MemoryManager",
				method: "getChatHistory",
				message: "Cache hit.",
			});

			const parsed = this.parseCachedMessages(cachedHistory.data);
			if (parsed) return parsed;
		}

		this.logger?.info({
			service: "MemoryManager",
			method: "getChatHistory",
			message: "Cache miss. Fetching from DB...",
		});

		const messages = await this.db.getChatHistory(sessionId);

		// If messages is an empty array but we found data in the cache, serve the cached data as fallback
		// and display an error message for tracing.
		if (!messages.length && cachedHistory) {
			this.logger?.error({
				service: "MemoryManager",
				method: "getChatHistory",
				message: "Database fetch failed. Falling back on stale cached data...",
			});

			const parsed = this.parseCachedMessages(cachedHistory.data);
			if (parsed) return parsed;
		}
		return messages;
	}

	async addMessage(
		message: NewMessage,
		storeDomain: string
		// sessionId: number
	) {
		const key = this.constructCacheKey(storeDomain, String(message.sessionId));

		// First get current chat history to append the new message to it.
		const chatHistory = await this.getChatHistory(
			storeDomain,
			message.sessionId
		);

		// Add the message to the database to get a unique ID for it:
		const storedMessage = await this.db.addMessages(message);

		// If successfully added to DB, updateCache
		if (storedMessage.success) {
			chatHistory.push(storedMessage.data);

			// Fire and forget, no need to await for resolving the promise.
			this.cache
				.set(key, JSON.stringify(chatHistory), this.TTL)
				.catch((err) => {
					this.logger?.warn({
						service: "MemoryManager",
						method: "addMessage",
						message: "Failed to write to update cache.",
						error: err instanceof Error ? err.message : err,
					});
				});
		}

		// return database payload so the server can decide what to do if there was a failure
		return storedMessage;
	}

	private parseCachedMessages(data: string) {
		try {
			return JSON.parse(data) as Message[];
		} catch (err) {
			this.logger?.warn({
				service: "MemoryManager",
				method: "parseCachedMessages",
				message: "Failed to parse cached message history.",
				error: err instanceof Error ? err.message : err,
			});
		}
	}

	private constructCacheKey(domain: string, chat_id: string) {
		return `${domain}:chat:${chat_id}`;
	}

	// =================
	// OLD METHODS
	// ==================

	// private async generateId(domain: string) {
	// 	const MAX_RETRIES = 100;
	// 	let retries = 0;

	// 	while (retries < MAX_RETRIES) {
	// 		const chat_id = nanoid(10);
	// 		const cacheKey = this.constructCacheKey(domain, chat_id);
	// 		const exists = await this.cache.has(cacheKey);
	// 		if (!exists) return chat_id;
	// 		retries++;
	// 	}

	// 	throw new (createError(
	// 		"ID_GENERATION_FAILED",
	// 		"chatHistoryService failed to generate new id after retries have been exhausted.",
	// 		500
	// 	))();
	// }

	// async getHistory(
	// 	domain: string,
	// 	chat_id: string,
	// 	limit = 50
	// ): Promise<Content[]> {
	// 	const cacheKey = this.constructCacheKey(domain, chat_id);
	// 	const messages = await this.client.lrange(cacheKey, 0, limit - 1);
	// 	const parsed = messages.map((msg) => JSON.parse(msg) as Content);

	// 	// Redis lpush stores newest first, but AI needs chronological order (oldest first)
	// 	const reversed = parsed.reverse();

	// 	// Defensive mechanism: Ensure conversation starts with a valid turn sequence
	// 	// Remove orphaned function calls or function responses from the start of history
	// 	// to prevent Gemini API errors
	// 	while (reversed.length > 0) {
	// 		const firstMessage = reversed[0];
	// 		const hasFunctionCall = firstMessage.parts?.some(
	// 			(part) => "functionCall" in part
	// 		);
	// 		const hasFunctionResponse = firstMessage.parts?.some(
	// 			(part) => "functionResponse" in part
	// 		);

	// 		// If conversation starts with a function call (model role) or function response (user role),
	// 		// it's incomplete - remove it to find a proper starting point
	// 		if (hasFunctionCall || hasFunctionResponse) {
	// 			console.log(
	// 				`🛡️ Removing orphaned ${
	// 					hasFunctionCall ? "function call" : "function response"
	// 				} from start of conversation history`
	// 			);
	// 			reversed.shift(); // Remove the first message
	// 			continue;
	// 		}

	// 		// If we reach here, the first message is a regular text message - good to go
	// 		break;
	// 	}

	// 	return reversed;
	// }

	// async addMessage(domain: string, chat_id: string, messages: Content[]) {
	// 	const cacheKey = this.constructCacheKey(domain, chat_id);

	// 	// Filter Content[] and keep as-is for storage
	// 	const storableMessages = messages.filter((msg) => {
	// 		// Check if message has valid structure
	// 		if (
	// 			!msg.role ||
	// 			!msg.parts ||
	// 			!Array.isArray(msg.parts) ||
	// 			msg.parts.length === 0
	// 		) {
	// 			console.log("🔴 Filtering out invalid message before storage:", msg);
	// 			return false;
	// 		}

	// 		// Check if parts have valid content
	// 		const hasValidParts = msg.parts.some((part) => {
	// 			// Check for text content
	// 			if ("text" in part && part.text && part.text.trim().length > 0) {
	// 				return true;
	// 			}
	// 			// Check for function calls
	// 			if ("functionCall" in part && part.functionCall) {
	// 				return true;
	// 			}
	// 			// Check for function responses
	// 			if ("functionResponse" in part && part.functionResponse) {
	// 				return true;
	// 			}
	// 			return false;
	// 		});

	// 		if (!hasValidParts) {
	// 			console.log(
	// 				"🔴 Filtering out message with empty parts before storage:",
	// 				msg
	// 			);
	// 			return false;
	// 		}

	// 		return true;
	// 	});

	// 	if (storableMessages.length === 0) {
	// 		return;
	// 	}
	// 	if (storableMessages.length === 1) {
	// 		await this.client.lpush(cacheKey, JSON.stringify(storableMessages[0]));
	// 		await this.client.expire(cacheKey, this.TTL);
	// 		return;
	// 	}

	// 	const pipeline = this.client.pipeline();
	// 	for (const msg of storableMessages) {
	// 		pipeline.lpush(cacheKey, JSON.stringify(msg));
	// 	}
	// 	pipeline.expire(cacheKey, this.TTL);

	// 	await pipeline.exec();
	// 	return;
	// }
}

async function memoryManager(fastify: FastifyInstance) {
	const manager = new MemoryManager(fastify.cache, fastify.db);
	fastify.decorate("memory", manager);
}

export default fastifyPlugin(memoryManager, {
	name: "memory_manager",
	dependencies: ["cache_manager", "database_manager"],
	decorators: { fastify: ["cache", "db"] },
});

declare module "fastify" {
	interface FastifyInstance {
		memory: MemoryManager;
	}
}
