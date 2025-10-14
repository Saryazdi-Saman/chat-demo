import { Static, Type } from "@fastify/type-provider-typebox";

export const envSchema = Type.Object({
	PORT: Type.Number({ default: 8000 }),
	HOST: Type.String({ default: "127.0.0.1" }),

	DB_HOST: Type.String(),
	DB_USER: Type.String(),
	DB_PASSWORD: Type.String(),
	DB_NAME: Type.String(),
	DB_URL: Type.String(),
	DB_PORT: Type.String(),
	// SQLite
	DB_FILE_NAME: Type.String(),

	REDIS_CONNECTION_URL: Type.Optional(Type.String()),
	REDIS_DB: Type.Optional(Type.Number({ default: 0 })),
	REDIS_TLS: Type.Optional(Type.Boolean({ default: false })),

	INVENTORY_REDIS_HOST: Type.String(),

	NODE_ENV: Type.String({ default: "development" }),

	INVENTORY_URL: Type.String(),

	OPENROUTER_API_KEY: Type.String(),
});

export type EnvConfig = Static<typeof envSchema>;
