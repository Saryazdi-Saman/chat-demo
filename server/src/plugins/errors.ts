import { FastifyInstance } from "fastify";

export default async function (app: FastifyInstance) {
  app.setErrorHandler(async (err, request, reply) => {
    if (err.validation) {
      reply.code(403);
      return err.message;
    }
    request.log.error({ err });
    reply.code(err.statusCode || 500);

    return err.message ?? "Sorry, there was an error processing your request.";
  });
}
