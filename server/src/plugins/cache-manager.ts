import fp from "fastify-plugin";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { LRUCache } from "lru-cache";
import { createClient, type RedisClientType } from "redis";

type CachePayload<T = string> = {
	data: T;
	isExpired?: boolean;
};

type InternalCacheRecord<T = string> = { data: T; expiresAt?: number };

const MAX_LOCAL_CACHE_ENTRIES = 20;

export interface Cache<K = string, V = string> {
	get(key: K): Promise<CachePayload<V> | null>;
	set(key: K, value: V, ttl?: number): Promise<void>;
	del(key: K): Promise<void>;
	has(key: K): Promise<boolean>;
	disconnect(): Promise<void>;
}

class LocalCacheAdapter implements Cache<string, string> {
	constructor(private cache: LRUCache<string, InternalCacheRecord>) {}
	async get(key: string) {
		const cacheData = this.cache.get(key) ?? null;
		if (cacheData) {
			return {
				data: cacheData.data,
				isExpired: cacheData?.expiresAt
					? cacheData.expiresAt < Date.now()
					: false,
			};
		}
		return null;
	}
	async set(key: string, value: string, ttl?: number) {
		this.cache.set(key, {
			data: value,
			expiresAt: ttl ? Date.now() + ttl : undefined,
		});
	}
	async del(key: string) {
		this.cache.delete(key);
	}

	async has(key: string) {
		return this.cache.has(key);
	}

	async disconnect(): Promise<void> {
		this.cache.clear();
	}
}

class RedisCacheAdapter implements Cache<string, unknown> {
	constructor(private redis: RedisClientType) {}
	async get(key: string) {
		const val = await this.redis.get(key);
		if (val) {
			const cacheData = JSON.parse(val) as InternalCacheRecord;
			return {
				data: cacheData.data,
				isExpired: cacheData?.expiresAt
					? cacheData.expiresAt < Date.now()
					: false,
			};
		} else return null;
	}

	async set(key: string, value: string, ttl?: number) {
		const payload: InternalCacheRecord = {
			data: value,
			expiresAt: ttl ? Date.now() + ttl : undefined,
		};
		await this.redis.set(key, JSON.stringify(payload));
	}

	async del(key: string) {
		await this.redis.del(key);
	}

	async has(key: string) {
		return !!(await this.redis.exists(key));
	}

	async disconnect(): Promise<void> {
		await this.redis.close();
	}
}

export class CacheManager implements Cache {
	private active: Cache;
	private readonly redisAdapter?: RedisCacheAdapter;
	private readonly lruAdapter: LocalCacheAdapter;
	private redisClient?: RedisClientType;
	private logger?: FastifyBaseLogger;
	private readonly MAX_BACKOFF = 60_000; // one minute backoff at most

	private constructor({
		redisURL,
		redisDB,
		maxLocalEntries,
		logger,
	}: {
		redisURL?: string;
		redisDB?: number;
		maxLocalEntries: number;
		logger?: FastifyBaseLogger;
	}) {
		this.logger = logger;

		//Setup Local cache first
		this.lruAdapter = new LocalCacheAdapter(
			new LRUCache<string, InternalCacheRecord>({
				max: maxLocalEntries,
			})
		);

		// Set Local Cache as active cache until Redis is up and running
		this.active = this.lruAdapter;

		// Add Redis Cache if available
		if (redisURL) {
			logger?.info({
				service: "Cache Manager",
				message: "Redis key detected...",
			});

			this.redisClient = createClient({
				url: redisURL,
				database: redisDB,
				// clientSideCache: {
				// 	ttl: 0,
				// 	maxEntries: maxLocalEntries,
				// 	evictPolicy: "LRU",
				// },
				socket: {
					reconnectStrategy: (retries) => {
						this.logger?.warn({
							service: "Cache Manager",
							message: `⚠️ Reconnect attempt #${retries}`,
						});
						return Math.min(retries * 100, this.MAX_BACKOFF);
					},
				},
			});

			this.redisAdapter = new RedisCacheAdapter(this.redisClient);
			this.addRedisListeners();
		}
	}

	private addRedisListeners() {
		if (!this.redisClient) return;
		this.redisClient
			.on("connect", () => {
				this.logger?.info({
					service: "CacheManager",
					message: "Connecting to Redis server...",
				});
			})
			.on("ready", () => {
				this.logger?.info({
					service: "CacheManager",
					message: "✅ Redis conncection established successfully!",
				});
				this.active = this.redisAdapter!;
			})
			.on("end", () => {
				this.logger?.info({
					service: "CacheManager",
					message: "Redis Connection Closed. Bye!",
				});
			})
			.on("error", async (err) => {
				this.logger?.error({
					service: "CacheManager",
					message: "Redis Client Error",
					error: err,
				});

				let connectionFaulty = false;
				try {
					const pong = await this.redisClient?.ping();
					if (!pong) {
						connectionFaulty = true;
					}
				} catch {
					connectionFaulty = true;
				}
				if (connectionFaulty) {
					this.logger?.warn({
						service: "Cache Manager",
						message:
							"⚠️ Fallling back to local cache while redis connection re-establishes",
					});
					this.active = this.lruAdapter;
				}
			})
			.on("reconnecting", () => {
				this.logger?.info({
					service: "CacheManager",
					message: "⚠️ Reconnecting to Redis server...",
				});
			});
	}

	private async connect() {
		if (this.redisClient) {
			this.logger?.info({
				service: "Cache Manager",
				message: "Connecting to Redis...",
			});
			await this.redisClient.connect();
		} else {
			this.logger?.warn({
				service: "Cache Manager",
				message: "No Redis URL found. Using local cache...",
			});
		}
	}

	public static async start({
		redisDB,
		redisURL,
		maxLocalEntries = 20,
		logger,
	}: {
		redisURL?: string;
		redisDB?: number;
		maxLocalEntries: number;
		logger?: FastifyBaseLogger;
	}) {
		logger?.info({
			service: "Cache Manager",
			message: "Initializing...",
		});

		const instance = new CacheManager({
			redisDB,
			redisURL,
			maxLocalEntries,
			logger,
		});

		await instance.connect();
		return instance;
	}
	async get(key: string) {
		return this.active.get(key);
	}
	async set(key: string, value: string, ttl?: number) {
		return this.active.set(key, value, ttl);
	}
	async del(key: string) {
		return this.active.del(key);
	}

	async has(key: string) {
		return this.active.has(key);
	}

	async isRedisHealthy(): Promise<boolean> {
		try {
			return (await this.redisClient?.ping()) === "PONG";
		} catch {
			return false;
		}
	}

	getStatus(): "redis" | "lru" {
		return this.active === this.redisAdapter ? "redis" : "lru";
	}

	async disconnect() {
		await this.redisAdapter?.disconnect();
		await this.lruAdapter.disconnect();
	}
}

async function cacheManager(fastify: FastifyInstance) {
	const redisURL = fastify.config.REDIS_CONNECTION_URL;
	const redisDB = fastify.config.REDIS_DB;

	const client = await CacheManager.start({
		redisDB,
		redisURL,
		maxLocalEntries: MAX_LOCAL_CACHE_ENTRIES,
		logger: fastify.log,
	});

	// add cache client to fastify instance for global access.
	fastify.decorate("cache", client);

	// Clean up Redis connection when Fastify shuts down
	fastify.addHook("onClose", async () => {
		await client.disconnect();
	});
}

export default fp(cacheManager, {
	name: "cache_manager",
});

declare module "fastify" {
	interface FastifyInstance {
		cache: Cache;
	}
}
