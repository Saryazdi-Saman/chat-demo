import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import { FastifyInstance } from "fastify";

export default async function (fastify: FastifyInstance) {
  fastify.withTypeProvider<TypeBoxTypeProvider>().get(
    "/check",
    {
      schema: {
        tags: ["Health"],
        summary: "Health check endpoint",
        description: "Returns the health status of the service",
        response: {
          200: {
            type: "object",
            properties: {
              status: { type: "string" },
              timestamp: { type: "string" },
            },
          },
        },
      },
    },
    async (request, reply) => {
      reply.status(200);
      return {
        status: "healthy",
        timestamp: new Date().toISOString(),
      };
    }
  );
}
