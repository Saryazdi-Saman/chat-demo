import { FastifyInstance } from "fastify";

export default async function (app: FastifyInstance) {
  app.setNotFoundHandler(async (_, reply) => {
    reply.code(404);
    return { error: "Not found" };
  });
}
