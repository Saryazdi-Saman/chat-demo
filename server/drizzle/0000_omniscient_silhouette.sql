CREATE TABLE `session_context` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`suggestions` text,
	`summary` text,
	`created_at` integer,
	FOREIGN KEY (`session_id`) REFERENCES `chat_session`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`type` text NOT NULL,
	`sender` text NOT NULL,
	`content` text NOT NULL,
	`tool_calls` text,
	`tool_call_id` text,
	`seen_by` text,
	`created_at` integer,
	FOREIGN KEY (`session_id`) REFERENCES `chat_session`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `message_created_at_idx` ON `messages` (`created_at`);--> statement-breakpoint
CREATE TABLE `chat_session` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`store_domain` text NOT NULL,
	`store_id` text NOT NULL,
	`started_at` integer,
	`last_message_at` integer
);
--> statement-breakpoint
CREATE INDEX `store_chat_sessions_idx` ON `chat_session` (`store_domain`);