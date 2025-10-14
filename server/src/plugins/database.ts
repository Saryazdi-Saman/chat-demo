import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { drizzle } from "drizzle-orm/libsql";
import { FastifyBaseLogger, FastifyInstance } from "fastify";
import pRetry from "p-retry";
import fastifyPlugin from "fastify-plugin";
import { migrate } from "drizzle-orm/libsql/migrator";

import * as schema from "../db/schema.js";

export type NewMessage = typeof schema.chatMessages.$inferInsert;
export type Message = typeof schema.chatMessages.$inferSelect;

type AddOneMessageResponse =
	| {
			success: true;
			data: Message;
	  }
	| {
			success: false;
			data?: undefined;
	  };

type AddManyMessagesResponse =
	| { success: true; data: Message[] }
	| { success: false; data?: undefined };

export class DatabaseManager {
	private db;
	private logger?;

	private constructor(dbKey: string, logger?: FastifyBaseLogger) {
		this.logger = logger;
		this.db = drizzle({ connection: dbKey, casing: "snake_case", schema });
	}

	public static async connect(dbKey: string, logger?: FastifyBaseLogger) {
		const __filename = fileURLToPath(import.meta.url);
		let dir = path.dirname(__filename);

		while (!fs.existsSync(path.join(dir, "package.json"))) {
			const parent = path.dirname(dir);
			if (parent === dir) break; // reached root
			dir = parent;
		}

		const projectRoot = dir;
		const manager = new DatabaseManager(dbKey, logger);

		await migrate(manager.db, {
			migrationsFolder: path.join(projectRoot, "drizzle"),
		});

		return manager;
	}

	/**
	 * Retrieves a paginated list of chat messages for a given session.
	 *
	 * Fetches `count` number of newest messages from the `chatMessages` table, ordered by `createdAt` in asc order
	 * (oldest first). Pagination is handled using a page number and a message count per page.
	 *
	 * @param sessionId - The unique ID of the chat session to retrieve messages for.
	 * @param count - The number of messages to return per page (default: `20`, capped at `100`).
	 * @param page - The page number to retrieve (default: `1`). Pages start at `1`.
	 *
	 * @returns A promise that resolves to an array of messages (`Message[]`).
	 * Returns an empty array if no messages are found or if a database error occurs.
	 *
	 * @example
	 * ```ts
	 * const messages = await dbManager.getMessages(123, 10, 2);
	 *
	 * console.log(`Retrieved ${messages.length} messages from page 2.`);
	 * ```
	 *
	 * @remarks
	 * - Automatically clamps `count` to a maximum of 100 and a minimum of 1.
	 * - Automatically clamps `page` to a minimum of 1.
	 * - Logs errors internally via `this.logger?.error`, but never throws.
	 * - Messages are ordered newest → oldest.
	 */
	async getChatHistory(
		sessionId: number,
		count: number = 20,
		page: number = 1
	) {
		const safePage = Math.max(1, page);
		const safeCount = Math.min(Math.max(count, 1), 100); // cap to 100 per page
		try {
			const messages = await this.db.query.chatMessages.findMany({
				where: (message, { eq }) => eq(message.sessionId, sessionId),
				offset: (safePage - 1) * safeCount,
				limit: safeCount,
				orderBy: (message, { desc }) => [desc(message.createdAt)],
			});
			messages.reverse();
			return messages;
		} catch (err) {
			this.logger?.error({
				service: "DatabaseManager",
				method: "getMessages",
				sessionId: sessionId,
				message: `Failed to get data - ${
					err instanceof Error ? err.message : err
				}`,
			});
			return [];
		}
	}

	/**
	 * Inserts a **single** chat message into the database with built-in retry logic for transient errors.
	 *
	 * Automatically retries on transient network or transaction errors (`ECONNRESET`, `ETIMEDOUT`, `40P01`, `40001`)
	 * and returns a typed success/failure response.
	 *
	 * @param messages - The message to insert (`NewMessage`).
	 * @param sessionId - The ID of the chat session this message belongs to.
	 *
	 * @returns A promise resolving to:
	 * - `{ success: true, data: Message }` on success.
	 * - `{ success: false }` on failure.
	 *
	 * @example
	 * ```ts
	 * const newMessage: NewMessage = {
	 *   sessionId: 42,
	 *   text: "Hey there!",
	 *   sender: "client",
	 * };
	 *
	 * const result = await dbManager.addMessages(newMessage, 42);
	 * if (result.success) {
	 *   console.log("Inserted message:", result.data);
	 * }
	 * ```
	 *
	 * @remarks
	 * - Retries up to 5 times with exponential backoff for transient errors.
	 * - Logs warnings for retried errors and errors for permanent failures.
	 */
	addMessages(messages: NewMessage): Promise<AddOneMessageResponse>;

	/**
	 * Inserts **multiple** chat messages** into the database with built-in retry logic for transient errors.
	 *
	 * Automatically retries on transient network or transaction errors (`ECONNRESET`, `ETIMEDOUT`, `40P01`, `40001`)
	 * and returns a typed success/failure response.
	 *
	 * @param messages - An array of messages to insert (`NewMessage[]`).
	 * @param sessionId - The ID of the chat session these messages belong to.
	 *
	 * @returns A promise resolving to:
	 * - `{ success: true, data: Message[] }` on success.
	 * - `{ success: false }` on failure.
	 *
	 * @example
	 * ```ts
	 * const msgs: NewMessage[] = [
	 *   { sessionId: 42, text: "Hello!", sender: "client" },
	 *   { sessionId: 42, text: "How are you?", sender: "client" },
	 * ];
	 *
	 * const result = await dbManager.addMessages(msgs, 42);
	 * if (result.success) {
	 *   console.log("Inserted:", result.data.length, "messages");
	 * }
	 * ```
	 *
	 * @remarks
	 * - Retries up to 5 times with exponential backoff for transient errors.
	 * - Logs warnings for retried errors and errors for permanent failures.
	 * - If an empty array is provided, returns `{ success: true, data: [] }`.
	 */
	addMessages(messages: NewMessage[]): Promise<AddManyMessagesResponse>;

	/**
	 * Internal implementation for both single and batch message inserts.
	 * Handles transient retries, structured logging, and consistent response typing.
	 */
	async addMessages(
		messages: NewMessage[] | NewMessage
	): Promise<AddOneMessageResponse | AddManyMessagesResponse> {
		const isArray = Array.isArray(messages);
		const input = isArray ? messages : [messages];
		if (isArray && input.length === 0) {
			return { success: true, data: [] };
		}
		try {
			const inserted = await pRetry(
				async () => {
					return await this.db
						.insert(schema.chatMessages)
						.values(input)
						.returning();
				},
				{
					retries: 5,
					factor: 2,
					randomize: true,
					maxTimeout: 10_000,
					onFailedAttempt: ({ error, retriesLeft }) => {
						if (
							"code" in error &&
							typeof error.code === "string" &&
							(["ECONNRESET", "ETIMEDOUT"].includes(error.code) ||
								["40P01", "40001"].includes(error.code))
						) {
							this.logger?.warn({
								service: "DatabaseManager",
								method: "addMessages",
								messages,
								message: `Network error: ${error.message}. ${retriesLeft} Retries left...`,
							});
						} else {
							this.logger?.error({
								service: "DatabaseManager",
								method: "addMessages",
								messages,
								message: `Unexpected error. Aborting retries.`,
							});
							throw error;
						}
					},
				}
			);
			if (isArray) return { success: true, data: inserted };
			return { success: true, data: inserted[0] };
		} catch (err) {
			this.logger?.error({
				service: "DatabaseManager",
				method: "addMessages",
				messages,
				err,
			});
			return { success: false };
		}
	}

	/**
	 * Creates a new chat session record for a given store.
	 *
	 * Inserts a row into the `chatSessions` table and returns the newly created session ID.
	 * If the insert fails (e.g., due to a database error or constraint violation),
	 * logs the error and returns `undefined` instead of throwing.
	 *
	 * @param storeDomain - The domain of the store this session is associated with (e.g. `"example-shop.com"`).
	 * @param storeId - The unique store identifier used to link the session to the store.
	 *
	 * @returns A promise that resolves to:
	 * - The numeric ID of the newly created chat session on success.
	 * - `undefined` if the insert fails or no row is returned.
	 *
	 * @example
	 * ```ts
	 * const sessionId = await dbManager.createNewSession("demo-shop.com", "store_abc123");
	 *
	 * if (sessionId) {
	 *   console.log("New chat session created with ID:", sessionId);
	 * } else {
	 *   console.error("Failed to create chat session");
	 * }
	 * ```
	 *
	 * @remarks
	 * - Uses the database’s `RETURNING` clause to fetch the inserted row’s `id`.
	 * - Logs errors internally via `this.logger?.error`, but does not throw.
	 */
	async createNewSession(storeDomain: string, storeId: string) {
		try {
			const inserted = await this.db
				.insert(schema.chatSessions)
				.values({
					storeDomain,
					storeId,
				})
				.returning({ id: schema.chatSessions.id });
			return inserted[0].id;
		} catch (err) {
			this.logger?.error({
				service: "DatabaseManager",
				method: "createNewSession",
				store: storeDomain,
				message: `Failed to create new session - ${
					err instanceof Error ? err.message : err
				}`,
			});
			return undefined;
		}
	}
}

async function databasePlugin(fastify: FastifyInstance) {
	const db = await DatabaseManager.connect(
		fastify.config.DB_FILE_NAME,
		fastify.log
	);
	fastify.decorate("db", db);
}

export default fastifyPlugin(databasePlugin, {
	name: "database_manager",
});

declare module "fastify" {
	interface FastifyInstance {
		db: DatabaseManager;
	}
}
