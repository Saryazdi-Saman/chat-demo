import fastifyAutoload from "@fastify/autoload";
import { join } from "desm";
import type { FastifyInstance, FastifyPluginOptions } from "fastify";

async function Chat(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
	fastify.register(fastifyAutoload, {
		dir: join(import.meta.url, "routes"),
		options: {
			prefix: "/v1/chat",
		},
	});
}

export default Chat;
