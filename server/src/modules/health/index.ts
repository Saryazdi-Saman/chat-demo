import fastifyAutoload from "@fastify/autoload";
import { join } from "desm";
import type { FastifyInstance, FastifyPluginOptions } from "fastify";

export default async function health(
  fastify: FastifyInstance,
  opts: FastifyPluginOptions
) {
  fastify.register(fastifyAutoload, {
    dir: join(import.meta.url, "routes"),
    options: {
      prefix: opts.prefix,
    },
  });
}