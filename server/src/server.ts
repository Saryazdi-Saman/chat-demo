import dotenv from "dotenv";
import type { FastifyServerOptions } from "fastify";
import { build } from "./app.js";
import closeWithGrace from "close-with-grace";

dotenv.config();

const opts: FastifyServerOptions = {
  logger: true,
  trustProxy: true,
};

const isDev = process.env.NODE_ENV !== "production";
const isTest = process.env.NODE_ENV === "test";

opts.logger = isDev
  ? {
      transport: {
        target: "pino-pretty",
      },
    }
  : !isTest;

const app = await build(opts);

const port = app.config.PORT;
const host = app.config.HOST;

app.listen({ port, host });

closeWithGrace(async ({ err }) => {
  if (err) {
    app.log.error({ err }, "server closing due to error");
  }
  console.log("shutting down gracefully");

  // Graceful shutdown
  await app.close();
});
