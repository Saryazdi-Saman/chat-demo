import { FastifyInstance } from "fastify";
import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";

import { HillzErr } from "../../../lib/errors.js";
import { ChatAgent } from "../sevices/chat-agent.js";

export default async function (fastify: FastifyInstance) {
	fastify.withTypeProvider<TypeBoxTypeProvider>().post(
		"/ai",
		{
			schema: {
				tags: ["Chat", "AI"],
				summary: "Initiate an AI-powered chat interaction",
				description:
					"Starts a new conversation or continues an existing one with the AI assistant.\n\nThe assistant is context-aware and tailors its responses using the store's inventory and metadata.\n\nThis allows users to ask product-specific questions and receive relevant answers based on available stock.",
				body: Type.Object({
					chat_id: Type.Optional(Type.Number()),
					message: Type.String(),
				}),
				response: { 200: Type.String() },
			},
		},
		async (req, reply) => {
			/**
			 * Everything that can throw should be eveluated first.
			 * Determin if the header should be 200 or something else
			 * flush down headers and start streaming
			 */

			// Check for origin
			const origin = req.headers.origin || req.headers.referer || undefined;
			if (!origin) {
				throw new HillzErr.ORIGIN_ERROR(origin);
			}
			const domain = new URL(origin).hostname;

			// Get sessionId if it doesn't exist
			const sessionId =
				req.body.chat_id ??
				(await fastify.memory.createNewSession(domain, domain));

			if (!sessionId)
				throw new HillzErr.FETCH_ERROR("Failed to create new chat session");

			// Get full chat history
			const assistant = new ChatAgent(
				fastify.config.OPENROUTER_API_KEY,
				fastify.store,
				fastify.memory,
				req.log
			);

			const chatHistory = await assistant.getChatHistory({
				message: {
					sessionId,
					type: "human_message",
					sender: "client",
					content: req.body.message,
				},
				storeDomain: domain,
			});

			reply.raw.setHeader("Content-Type", "text/event-stream");
			reply.raw.setHeader("Cache-Control", "no-cache");
			reply.raw.setHeader("Connection", "keep-alive");

			reply.raw.setHeader("Access-Control-Allow-Origin", "*");
			reply.raw.removeHeader("Access-Control-Allow-Credentials");
			reply.raw.flushHeaders();

			const heartbeat = setInterval(() => {
				reply.raw.write(": ping\n\n");
			}, 15000);
			reply.raw.on("close", () => clearInterval(heartbeat));

			const stream = assistant.answerQuery({
				chatHistory,
				sessionId,
				storeDomain: domain,
			});

			try {
				for await (const chunk of stream) {
					reply.raw.write(`event: message\ndata: ${JSON.stringify(chunk)}\n\n`);
				}
				reply.raw.write("event: done\ndata: [DONE]\n\n");
			} catch (err) {
				reply.raw.write(
					`event: error\ndata: [ERROR]${
						err instanceof Error ? err.message : err
					}\n\n`
				);
			} finally {
				reply.raw.end();
			}
		}
	);
}
