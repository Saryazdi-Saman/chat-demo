import { sqliteTable as table } from "drizzle-orm/sqlite-core";
import * as t from "drizzle-orm/sqlite-core";

export const chatSessions = table(
	"chat_session",
	{
		id: t.int().primaryKey({ autoIncrement: true }),
		storeDomain: t.text().notNull(),
		storeId: t.text().notNull(),
		startedAt: t.integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()),
		lastMessageAt: t
			.integer({ mode: "timestamp_ms" })
			.$defaultFn(() => new Date()),
	},
	(table) => [t.index("store_chat_sessions_idx").on(table.storeDomain)]
);

export const chatMessages = table(
	"messages",
	{
		id: t.int().primaryKey({ autoIncrement: true }),
		sessionId: t
			.int()
			.references(() => chatSessions.id)
			.notNull(),
		type: t
			.text({
				enum: ["tool_response", "ai_message", "human_message"],
			})
			.notNull(), // tool call, tool response, message
		sender: t.text({ enum: ["tool", "ai", "client", "admin"] }).notNull(), // tool, ai, costumer, admin
		content: t.text().notNull(),
		toolCalls: t.text(),
		toolCallId: t.text(),
		seenBy: t.text({ mode: "json" }).$type<("ai" | "admin" | "client")[]>(), // ai, admin, user
		createdAt: t.integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()),
	},
	(table) => [t.index("message_created_at_idx").on(table.createdAt)]
);

export const SessionContext = table("session_context", {
	id: t.int().primaryKey({ autoIncrement: true }),
	sessionId: t
		.int()
		.references(() => chatSessions.id)
		.notNull(),
	suggestions: t.text(),
	summary: t.text(),
	createdAt: t.integer({ mode: "timestamp_ms" }).$defaultFn(() => new Date()),
});
