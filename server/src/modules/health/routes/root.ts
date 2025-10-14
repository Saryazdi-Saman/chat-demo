import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { FastifyInstance } from "fastify";

export default async function (fastify: FastifyInstance) {
  fastify.withTypeProvider<TypeBoxTypeProvider>().get(
    "/",
    {
      schema: {
        tags: ["Health"],
        summary: "Root endpoint",
        description: "Returns basic API information",
        response: {
          200: {
            type: "object",
            properties: {
              message: { type: "string" },
              service: { type: "string" },
              version: { type: "string" },
              timestamp: { type: "string" },
            },
          },
        },
      },
    },
    async (request, reply) => {
      console.log("🏠 Root endpoint accessed");
      reply.status(200);
      return {
        message: "Hillz AI API is running",
        service: "hillz-ai-chatbot",
        version: "1.0.0",
        timestamp: new Date().toISOString(),
      };
    }
  );
}
