import { Type, type TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { FastifyInstance } from "fastify";

export default async function (fastify: FastifyInstance) {
	fastify.withTypeProvider<TypeBoxTypeProvider>().get(
		"/",
		{
			schema: {
				tags: ["Chat"],
				summary: "Initiate an AI-powered chat interaction",
				response: {
					200: Type.Object({
						message: Type.String(),
					}),
				},
			},
		},
		async (request, reply) => {
			reply.status(200);
			return {
				message: "GET is working on ROOT",
			};
		}
	);
	fastify.withTypeProvider<TypeBoxTypeProvider>().post(
		"/",
		{
			schema: {
				tags: ["Chat"],
				summary: "Initiate an AI-powered chat interaction",
				description:
					"Starts a new conversation or continues an existing one with the AI assistant.\n\nThe assistant is context-aware and tailors its responses using the store's inventory and metadata.\n\nThis allows users to ask product-specific questions and receive relevant answers based on available stock.",

				response: {
					200: Type.Object({
						message: Type.String(),
					}),
				},
			},
		},
		async (request, reply) => {
			reply.status(200);
			return {
				message: "POST is working on ROOT",
			};
		}
	);
}
