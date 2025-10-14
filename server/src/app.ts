import fastify from "fastify";
import fastifyAutoload from "@fastify/autoload";
import { join } from "desm";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import fastifyEnv from "@fastify/env";
import { EnvConfig, envSchema } from "./env.config.js";
import type { FastifyServerOptions } from "fastify";
import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import fastifyCors from "@fastify/cors";

export async function build(opts: FastifyServerOptions) {
	const app = fastify(opts).withTypeProvider<TypeBoxTypeProvider>();

	await app.register(fastifyEnv, {
		schema: envSchema,
		dotenv: true,
	});

	// Environment-aware CORS configuration
	const corsOrigin = true;
	// app.config.NODE_ENV === "production"
	//   ? ["https://hillz-assistant.vercel.app"]
	//   : true; // Allow all origins in dev/test for local testing

	await app.register(fastifyCors, {
		origin: corsOrigin,
		credentials: true,
	});

	// Override origin header for testing in dev/test environments
	// if (app.config.NODE_ENV !== "production") {
	// app.addHook("onRequest", async (request, _reply) => {
	//   // Override origin to simulate curvemotors.ca for local testing
	//   request.headers.origin = "https://curvemotors.ca";
	// });
	// }

	// Register Swagger for OpenAPI documentation
	await app.register(swagger, {
		openapi: {
			openapi: "3.0.3",
			info: {
				title: "Hillz AI API",
				description:
					"AI-powered API service with chat capabilities and agent management",
				version: "1.0.0",
				contact: {
					name: "Hillz AI Team",
				},
				license: {
					name: "MIT",
					url: "https://opensource.org/licenses/MIT",
				},
			},
			servers: [
				{
					url: "http://localhost:8000",
					description: "Development server",
				},
				{
					url: "https://api.hillz.ai",
					description: "Production server",
				},
			],
			tags: [
				{ name: "AI", description: "AI agent operations" },
				{ name: "Chat", description: "Chat with support" },
				{ name: "Health", description: "Service health monitoring" },
				{ name: "Monitoring", description: "System status and metrics" },
			],
		},
	});

	// Register Swagger UI
	await app.register(swaggerUi, {
		routePrefix: "/docs",
		uiConfig: {
			docExpansion: "full",
			deepLinking: false,
		},
		uiHooks: {
			onRequest: function (request, reply, next) {
				next();
			},
			preHandler: function (request, reply, next) {
				next();
			},
		},
		staticCSP: true,
		transformStaticCSP: (header) => header,
		transformSpecification: (swaggerObject) => {
			return swaggerObject;
		},
		transformSpecificationClone: true,
	});

	app.register(fastifyAutoload, {
		dir: join(import.meta.url, "plugins"),
		encapsulate: false,
	});

	app.register(fastifyAutoload, {
		dir: join(import.meta.url, "modules"),
		encapsulate: false,
		maxDepth: 1,
	});

	return app;
}

declare module "fastify" {
	interface FastifyInstance {
		config: EnvConfig;
	}
}
