import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import fp from "fastify-plugin";
import { RawCar, RawCarSchema } from "../schemas/car-inventory.js";
import * as z from "zod";
import type {
	FilterableCarOptions,
	FuelType,
	TCar,
	TInventory,
} from "../types/inventory.js";
import { Cache } from "./cache-manager.js";
import pRetry, { AbortError } from "p-retry";

type ComparativeOps = {
	lt?: number;
	gt?: number;
	eq?: number;
};

type SearchableFields = {
	make?: string[];
	model?: string[];
	color?: string[];
	trim?: string[];
	fuelType?: FuelType[];
	year?: ComparativeOps;
	price?: ComparativeOps;
	odometer?: ComparativeOps;
	bodyStyle?: string;
	driveType?: string;
	transmission?: string;
	engineCylinder?: string;
	engineType?: string;
	passengers?: ComparativeOps;
	features?: string[];
};

/**
 * Service for fetching and querying store inventory data.
 *
 * Responsibilities:
 *  - Provides cached access to inventory and store information to minimize API calls.
 *  - Normalizes raw API data (e.g., casing, fuel types) into a consistent structure.
 *  - Exposes search and aggregation utilities for inventory exploration.
 *
 * Exposed methods:
 *   1. getStoreInfo(domain): Returns store metadata such as address, hours, etc.
 *
 *   2. inventoryOverview(domain): Returns aggregated metadata for an inventory:
 *        - unique values (e.g., makes, models, trims, colors)
 *        - ranges (e.g., min/max year, price, odometer)
 *      Used to build valid search filters.
 *
 *   3. searchInventory(domain, filters): Returns a concise table of matching cars.
 *        - Applies all filters as AND logic.
 *        - String filters use case-insensitive whole-word matching.
 *        - ComparativeOps (gt/lt/eq) supported for numeric fields.
 *
 *   4. getByVin(domain, vin): Retrieves and returns detailed info for a single car.
 *
 * Caching:
 *   - Results are cached per storeDomain in Redis (1h TTL for inventory, 24h TTL for store info).
 *   - Expired cache falls back to stale data until fresh data is successfully fetched.
 */

export class StoreService {
	private logger?: FastifyBaseLogger;
	private readonly baseUrl: string;
	private cacheManager: Cache<string, unknown>;

	constructor({
		logger,
		cacheManager,
		baseUrl,
	}: {
		logger?: FastifyBaseLogger;
		cacheManager: Cache<string, unknown>;
		baseUrl: string;
	}) {
		this.baseUrl = baseUrl;
		this.cacheManager = cacheManager;
		this.logger = logger;
	}

	/**
	 * Retrieves store information (e.g., address, hours, contact info).
	 *
	 * ⚠️ Not yet implemented.
	 *
	 * This method is defined for API completeness but will always return `undefined`
	 * until a backend endpoint for store metadata becomes available.
	 *
	 * @throws {Error} (future) May throw if API call fails once implemented.
	 * @returns Currently always `undefined`.
	 *
	 * @note Do not rely on this method in production until it is implemented.
	 */
	async getStoreInfo() {
		// Should be implemented once there is an api endpoint availble to get the store data
		return undefined;
	}

	/**
	 * Provides an aggregated overview of a store's inventory, including
	 * unique values and numeric ranges that can be used to build valid
	 * search filters.
	 *
	 * Return values:
	 * - Returns a `FilterableCarOptions` object containing unique values and ranges
	 *   if inventory data is available.
	 * - Returns `null` if inventory data could not be fetched.
	 *
	 * @param storeDomain - Unique domain of the store (used to fetch/cache inventory data).
	 * @returns FilterableCarOptions summary object, or `null` if fetch failed.
	 */
	async inventoryOverview(
		storeDomain: string
	): Promise<FilterableCarOptions | null> {
		const data = await this.getData(storeDomain, "inventory");
		return data ? data.filters : null;
	}

	/**
	 * Searches the store inventory for cars matching the provided filters and
	 * returns a markdown-formatted summary table.
	 *
	 * Behavior:
	 * - All filters are applied as AND conditions (car must satisfy every filter).
	 * - The result is grouped by make, with each row representing one car.
	 * - Output is optimized for LLM consumption (Markdown table format).
	 *
	 * Return values:
	 * - Returns a markdown string with a table of matching cars if search succeeds.
	 * - Returns a markdown string containing "NO MATCH FOUND" if search succeeds but no cars matched.
	 * - Returns `null` if there was an error fetching inventory data (e.g., cache miss + API failure).
	 *
	 * @param storeDomain - Unique domain of the store (used to fetch/cache inventory data).
	 * @param filters - Object containing filter criteria (make, model, year, price, etc.).
	 * @returns Markdown-formatted string (table of cars) or `null` if fetch failed.
	 */
	async searchInventory(
		storeDomain: string,
		filters: SearchableFields
	): Promise<string | null> {
		const data = await this.getData(storeDomain, "inventory");
		if (!data) return null;
		const cars = this.filterCars(data.cars, filters);
		const flatContext: Record<string, string[]> = {};

		cars.forEach((car) => {
			const make = car.summary.make;
			if (!(make in flatContext)) {
				flatContext[make] = [];
			}
			flatContext[make].push(
				`| $${car.summary.price.promo ?? car.summary.price.sell} | ${
					car.summary.year
				} | ${car.summary.model} | ${car.summary.color.exterior ?? "N/A"} | ${
					car.summary.odometer ?? "N/A"
				} | ${car.summary.bodyStyle ?? "N/A"} | ${
					car.summary.driveType ?? "N/A"
				} | ${car.summary.engineCylinders ?? "N/A"} | ${
					car.summary.transmission ?? "N/A"
				} | ${car.summary.trim?.replace(/\|/g, "-") ?? "N/A"} | ${
					car.summary.vin
				} |`
			);
		});

		let response =
			"| Price | Year | Model | Color | Odometer | BodyStyle | Drive | Cyl | Trans | Trim | VIN |";

		let totalMatch = 0;

		for (const [key, val] of Object.entries(flatContext)) {
			response += `\n\n## ${key.toUpperCase()}\n${val.join("\n")}`;
			totalMatch += val.length;
		}

		response += totalMatch
			? `\n\nTOTAL ITEMS: ${totalMatch}`
			: "\n\nNO MATCH FOUND";

		return response;
	}

	/**
	 * Retrieves detailed information about a single car from the store inventory,
	 * identified by its VIN.
	 *
	 * Return values:
	 * - Returns the matching `TCar` if found.
	 * - Returns `null` if:
	 *   - The VIN does not exist in the inventory, OR
	 *   - Inventory data could not be fetched (cache + API failure).
	 *
	 * @param storeDomain - Unique domain of the store (used to fetch/cache inventory data).
	 * @param vin - Vehicle Identification Number of the car to retrieve.
	 * @returns `TCar` if found, otherwise `null`.
	 */
	async getByVin(storeDomain: string, vin: string): Promise<TCar | null> {
		const data = await this.getData(storeDomain, "inventory");
		if (!data) return null;
		return data.cars.find((car) => car.summary.vin === vin) ?? null;
	}

	// private filterCars(cars: TCar[], filters: SearchableFields): TCar[] {
	// 	return cars.filter((car) => {
	// 		const s = car.summary;
	// 		const f = { ...filters };

	// 		for (const key of Object.keys(f)) {
	// 			const val = f[key as keyof typeof f];

	// 			if (typeof val === "string") {
	// 				f[key as keyof typeof f] = sanitizeFilterValue(val) as any;
	// 			}

	// 			if (Array.isArray(val)) {
	// 				f[key as keyof typeof f] = val
	// 					.map((v) => sanitizeFilterValue(v) as any)
	// 					.filter((v): v is string => !!v);
	// 			}
	// 		}

	// 		// make, model, trim
	// 		if (!matchesStringOrArray(s.make, f.make)) return false;
	// 		if (!matchesStringOrArray(s.model, f.model)) return false;
	// 		if (!matchesStringOrArray(s.trim ?? undefined, f.trim)) return false;

	// 		if (f.color) {
	// 			const exteriorColor = s.color.exterior ?? "";

	// 			let colorMatch: boolean;

	// 			if (Array.isArray(f.color)) {
	// 				colorMatch = f.color.some(
	// 					(fc) => exteriorColor.toLowerCase() === fc.toLowerCase()
	// 				);
	// 			} else {
	// 				colorMatch = exteriorColor.toLowerCase() === f.color.toLowerCase();
	// 			}

	// 			if (!colorMatch) return false;
	// 		}

	// 		// fuel type
	// 		if (f.fuelType && !f.fuelType.includes(s.fuel.type)) return false;

	// 		// year, odometer, price
	// 		if (!matchesComparativeOps(s.year, f.year)) return false;
	// 		if (!matchesComparativeOps(s.odometer ?? undefined, f.odometer))
	// 			return false;
	// 		if (!matchesComparativeOps(s.price.promo ?? s.price.sell, f.price))
	// 			return false;

	// 		// body / drive / transmission / engine
	// 		if (
	// 			f.bodyStyle &&
	// 			s.bodyStyle?.toLowerCase() !== f.bodyStyle.toLowerCase()
	// 		)
	// 			return false;
	// 		if (
	// 			f.driveType &&
	// 			s.driveType?.toLowerCase() !== f.driveType.toLowerCase()
	// 		)
	// 			return false;
	// 		if (
	// 			f.transmission &&
	// 			s.transmission?.toLowerCase() !== f.transmission.toLowerCase()
	// 		)
	// 			return false;
	// 		if (
	// 			f.engineCylinder &&
	// 			s.engineCylinders?.toLowerCase() !== f.engineCylinder.toLowerCase()
	// 		)
	// 			return false;
	// 		if (
	// 			f.engineType &&
	// 			s.engine?.toLowerCase() !== f.engineType.toLowerCase()
	// 		)
	// 			return false;

	// 		// passengers
	// 		if (!matchesComparativeOps(s.passenger ?? undefined, f.passengers))
	// 			return false;

	// 		// features: check all feature arrays
	// 		if (f.features && f.features.length > 0) {
	// 			const allFeatures = [
	// 				...car.details.exterior,
	// 				...car.details.interior,
	// 				...car.details.entertainment,
	// 				...car.details.safety,
	// 				...car.details.mechanical,
	// 				...car.details.moreOptions,
	// 				...car.details.tags,
	// 			];
	// 			if (car.summary.trim) {
	// 				allFeatures.push(car.summary.trim);
	// 			}

	// 			// ✅ Pass if ANY feature matches exactly
	// 			const hasAny = f.features.some((req) =>
	// 				allFeatures.some((feat) => containsWholeWord(feat, req))
	// 			);

	// 			if (!hasAny) return false;
	// 		}

	// 		return true; // ✅ passed all filters
	// 	});
	// }

	private filterCars(cars: TCar[], filters: SearchableFields): TCar[] {
		// 🧹 Normalize & sanitize filters once
		const f: SearchableFields = this._sanitizeFilters(filters);

		return cars.filter((car) => {
			const s = this._normalizeSummary(car.summary);

			// make, model, trim
			if (!this._matchStringOrArray(s.make, f.make)) return false;
			if (!this._matchStringOrArray(s.model, f.model)) return false;
			if (!this._matchStringOrArray(s.trim, f.trim)) return false;

			// color
			if (f.color?.length) {
				const color = s.color?.exterior?.toLowerCase() ?? "";
				if (!f.color.some((c) => color.includes(c))) return false;
			}

			// fuel type
			if (f.fuelType?.length && !f.fuelType.includes(s.fuelType)) return false;

			// numeric ranges
			if (!this._matchComparative(s.year, f.year)) return false;
			if (!this._matchComparative(s.odometer, f.odometer)) return false;
			if (!this._matchComparative(s.price, f.price)) return false;
			if (!this._matchComparative(s.passengers, f.passengers)) return false;

			// body/drive/transmission/engine
			if (f.bodyStyle && s.bodyStyle !== f.bodyStyle) return false;
			if (f.driveType && s.driveType !== f.driveType) return false;
			if (f.transmission && s.transmission !== f.transmission) return false;
			if (f.engineCylinder && s.engineCylinder !== f.engineCylinder)
				return false;
			if (f.engineType && s.engineType !== f.engineType) return false;

			// features
			if (f.features?.length) {
				const allFeatures = [
					...car.details.exterior,
					...car.details.interior,
					...car.details.entertainment,
					...car.details.safety,
					...car.details.mechanical,
					...car.details.moreOptions,
					...car.details.tags,
				].map((x) => x.toLowerCase());

				if (s.trim) allFeatures.push(s.trim);

				const match = f.features.some((feat) =>
					allFeatures.some((x) => x.includes(feat))
				);
				if (!match) return false;
			}

			return true;
		});
	}

	private async getData(storeDomain: string, dataType: "store" | "inventory") {
		//First try to get data from the cache
		this.logger?.info({
			service: "StoreService",
			method: "getData",
			source: storeDomain,
			message: "Checking cache for data...",
		});
		const key = `${dataType}:${storeDomain}`;
		const payload = await this.cacheManager.get(key);

		// If we find data in cache that is fresh, serve it
		if (payload && !payload.isExpired) {
			this.logger?.info({
				service: "StoreService",
				method: "getData",
				source: storeDomain,
				message: "Cache hit",
			});
			return payload.data as TInventory;
		}
		this.logger?.info({
			service: "StoreService",
			method: "getData",
			source: storeDomain,
			message: `Cache miss. ${
				payload && payload.isExpired ? "Expired Data" : "No Data"
			} `,
		});
		// If data is expired or none existant, fetch fresh data
		const freshData = await this.fetchFreshData(storeDomain);
		if (!freshData) {
			return payload ? (payload.data as TInventory) : null;
		}

		await this.cacheManager.set(key, freshData, 60 * 60 * 1_000);
		return freshData;
	}

	private async fetchFreshData(
		inventoryURL: string
	): Promise<TInventory | undefined> {
		this.logger?.info({
			service: "StoreService",
			method: "fetchFreshData",
			source: inventoryURL,
			message: "Fetching fresh data...",
		});
		const rawData = await this.fetchRaw(inventoryURL);
		if (!rawData) {
			return undefined;
		}
		const rawCars = await this.parseCars(rawData);
		this.logger?.info({
			service: "StoreService",
			method: "fetchFreshData",
			source: inventoryURL,
			message: "Normalizing car data...",
		});
		const cars = this.normalizeCars(rawCars);
		this.logger?.info({
			service: "StoreService",
			method: "fetchFreshData",
			source: inventoryURL,
			message: "Extracting unique filterable values...",
		});
		const filters = this.extractFilters(cars);

		this.logger?.info({
			service: "StoreService",
			method: "fetchFreshData",
			message: `Fresh data fetched successfully!`,
		});

		return { cars, filters };
	}

	private async fetchRaw(url: string) {
		this.logger?.info({
			service: "StoreService",
			method: "fetchRaw",
			dataSource: url,
			message: `Fetching data...`,
		});
		try {
			const response = await pRetry(
				async (attempt) => {
					this.logger?.info({
						service: "StoreService",
						method: "fetchRaw",
						dataSource: url,
						message: `Fetch attempt #${attempt}`,
					});
					// const base = new URL(this.baseUrl);
					const fullUrl = new URL(url, this.baseUrl);
					const res = await fetch(fullUrl.toString(), {
						method: "POST",
						headers: { "Content-Type": "application/json" },
					});

					if (!res.ok) {
						const body = await res.text().catch(() => "");
						if ([429, 500, 502, 503, 504].includes(res.status)) {
							throw new Error(
								`[BAD SERVER RESPONSE] Fetch failed: ${res.status} ${res.statusText}\n${body}\nurl: ${url}`,
								{ cause: res.status }
							);
						} else {
							throw new AbortError(
								`[BAD SERVER RESPONSE] Fetch failed: ${res.status} ${res.statusText}\n${body}\nurl: ${url}`
							);
						}
					}
					return await res.json();
				},
				{
					retries: 5,
					factor: 2,
					randomize: true,
					maxTimeout: 30_000,
					onFailedAttempt: ({ error, attemptNumber, retriesLeft }) => {
						this.logger?.warn({
							service: "StoreService",
							method: "fetchRaw",
							dataSource: url,
							message: error.message,
						});
						this.logger?.error({
							service: "StoreService",
							method: "fetchRaw",
							dataSource: url,
							message: `Attempt ${attemptNumber} failed. ${retriesLeft} retries left.`,
						});
					},
				}
			);

			return response;
		} catch (err) {
			this.logger?.error({
				service: "StoreService",
				method: "FetchRaw",
				dataSource: url,
				message: `Failed to fetch inventory data - ${
					err instanceof Error ? err.message : err
				}`,
			});
			return undefined;
		}
	}

	private async parseCars(data: unknown) {
		this.logger?.info({
			service: "StoreService",
			method: "parseCars",
			message: `strating...`,
		});
		const parsed: RawCar[] = [];
		let errorCounter: number = 0;
		if (
			data &&
			typeof data === "object" &&
			"cars" in data &&
			data.cars &&
			typeof data.cars === "object" &&
			"current" in data.cars &&
			data.cars.current &&
			Array.isArray(data.cars.current)
		) {
			for (const car of data.cars.current) {
				const { data, success, error } = RawCarSchema.safeParse(car);
				if (success) {
					parsed.push(data);
				} else {
					this.logger?.warn({
						service: "StoreService",
						method: "parseCars",
						message: `Failed to parse data:\n\n${z.prettifyError(error)}`,
					});
					errorCounter += 1;
				}
			}

			this.logger?.info({
				service: "StoreService",
				method: "parseCars",
				message: `Parsing done! success: ${parsed.length} - fail: ${errorCounter}`,
			});

			return parsed;
		}
		this.logger?.error({
			service: "StoreService",
			method: "parseCars",
			message: `Parsing Failed! Unexpected data structure.\n\n${JSON.stringify(
				data,
				null,
				2
			)}`,
		});
		return [];
	}
	private normalizeCars(data: RawCar[]): TCar[] {
		const normalize = (s?: string | null) => {
			return s?.trim().length ? s?.trim().toLowerCase() : null;
		};

		const normalizeCylinders = (input?: string | null): string | null => {
			if (!input) return null;

			const match = input.match(/(\d+)\s*cylinder/i);
			if (match) {
				return match[1]; // just the number
			}
			return input.trim().toLowerCase(); // keep original if no numeric match
		};

		return data.map((d) => ({
			details: {
				exterior: d.Vehicle.standard?.EXTERIOR ?? [],
				interior: d.Vehicle.standard?.INTERIOR ?? [],
				entertainment: d.Vehicle.standard?.ENTERTAINMENT ?? [],
				safety: d.Vehicle.standard?.SAFETY ?? [],
				mechanical: d.Vehicle.standard?.MECHANICAL ?? [],
				moreOptions: d.more_option,
				disclaimer: d.disclaimer?.trim().length ? d.disclaimer : null,
				disclosure: d.disclosure?.trim().length ? d.disclosure : null,
				comments: d.comment?.trim().length ? d.comment : null,
				tags: d.tags,
			},
			summary: {
				vin: d.Vehicle.vin_number,
				year: d.Vehicle.model_year,
				model: normalize(d.Vehicle.model)!,
				make: normalize(d.Vehicle.make)!,
				trim: normalize(d.Vehicle.trim),
				price: {
					sell: d.sell_price,
					promo: d.special_price,
					cash: d.cash_price,
				},
				fuel: {
					type: this.normalizeFuelType(d.Vehicle.fuel_type),
					unit: d.Vehicle.fuel_unit,
					hwy: d.Vehicle.hwy_fuel,
					city: d.Vehicle.city_fuel,
				},
				color: {
					interior: normalize(d.Vehicle.interior_color?.name),
					exterior: normalize(d.Vehicle.exterior_color?.name),
				},
				odometer: d.odometer,
				odometerHour: d.odometer_hour,
				bodyStyle:
					normalize(d.Vehicle.body_style) ??
					normalize(d.Vehicle.BodyStyle?.name),
				driveType: normalize(d.Vehicle.drive_type),
				transmission: normalize(d.Vehicle.Transmission?.name),
				engineCylinders: normalizeCylinders(d.Vehicle.engine_cylinders),
				engine: normalize(d.Vehicle.engine_type),
				bedLength: normalize(d.bed_length),
				passenger: d.Vehicle.passenger,
				doors: d.Vehicle.doors,
			},
		}));
	}

	private extractFilters(cars: TCar[]): FilterableCarOptions {
		const filters: FilterableCarOptions = {
			maxPrice: undefined,
			minPrice: undefined,
			make: [],
			model: [],
			colors: [],
			trim: [],
			fuelType: [],
			maxYear: undefined,
			minYear: undefined,
			minOdometer: undefined,
			maxOdometer: undefined,
			bodyStyle: [],
			driveType: [],
			transmission: [],
			engineCylinder: [],
			engineType: [],
			passengers: [],
		};

		cars.forEach((car) => {
			filters.make.push(car.summary.make);
			filters.model.push(car.summary.model);

			const firstTrimPart = car.summary.trim
				?.split(/[|,*/]+/)[0]
				?.trim()
				.toLowerCase();

			if (firstTrimPart && firstTrimPart.length) {
				filters.trim.push(firstTrimPart);
			}

			if (car.summary.color.exterior) {
				filters.colors.push(car.summary.color.exterior);
			}

			const price: number = car.summary.price.promo ?? car.summary.price.sell;

			filters.minPrice = Math.min(filters.minPrice ?? price, price);
			filters.maxPrice = Math.max(filters.maxPrice ?? price, price);

			filters.minYear = Math.min(
				filters.minYear ?? car.summary.year,
				car.summary.year
			);

			filters.maxYear = Math.max(
				filters.maxYear ?? car.summary.year,
				car.summary.year
			);

			if (car.summary.odometer) {
				filters.maxOdometer = Math.max(
					filters.maxOdometer ?? car.summary.odometer,
					car.summary.odometer
				);
				filters.minOdometer = Math.min(
					filters.minOdometer ?? car.summary.odometer,
					car.summary.odometer
				);
			}

			if (car.summary.bodyStyle) {
				filters.bodyStyle.push(car.summary.bodyStyle);
			}
			if (car.summary.driveType) {
				filters.driveType.push(car.summary.driveType);
			}

			if (car.summary.transmission) {
				filters.transmission.push(car.summary.transmission);
			}

			// const cylinders = normalizeCylinders(car.summary.engineCylinders);

			if (car.summary.engineCylinders) {
				filters.engineCylinder.push(car.summary.engineCylinders);
			}

			if (car.summary.engine) {
				filters.engineType.push(car.summary.engine);
			}

			if (car.summary.passenger) {
				filters.passengers.push(car.summary.passenger);
			}

			filters.fuelType.push(car.summary.fuel.type);
		});

		return {
			make: Array.from(new Set(filters.make)),
			model: Array.from(new Set(filters.model)),
			colors: Array.from(new Set(filters.colors)),
			trim: Array.from(new Set(filters.trim)),
			maxYear: filters.maxYear,
			minYear: filters.minYear,
			maxOdometer: filters.maxOdometer,
			minOdometer: filters.minOdometer,
			maxPrice: filters.maxPrice,
			minPrice: filters.minPrice,
			bodyStyle: Array.from(new Set(filters.bodyStyle)),
			driveType: Array.from(new Set(filters.driveType)),
			transmission: Array.from(new Set(filters.transmission)),
			engineCylinder: Array.from(new Set(filters.engineCylinder)),
			engineType: Array.from(new Set(filters.engineType)),
			passengers: Array.from(new Set(filters.passengers)),
			fuelType: Array.from(new Set(filters.fuelType)),
		};
	}

	private normalizeFuelType(input?: string | null): FuelType {
		if (!input) return "other";

		const val = input.trim().toLowerCase();

		// Gasoline / Petrol
		if (
			/(gasoline|gas|petrol|unleaded|regular|premium|super|benzine)/.test(val)
		) {
			return "gasoline";
		}

		// Diesel
		if (/diesel|tdi/.test(val)) {
			return "diesel";
		}

		// Electric
		if (
			/(electric|ev|bev|battery electric|full electric|zero emission)/.test(val)
		) {
			return "electric";
		}

		// Hybrid (non-plug in)
		if (/hybrid|hev/.test(val) && !/plug/.test(val)) {
			return "hybrid";
		}

		// Plug-in Hybrid (PHEV)
		if (/plug[- ]?in|phev/.test(val)) {
			return "plug_in_hybrid";
		}

		// Flex Fuel (E85, FFV)
		if (/flex|e85/.test(val)) {
			return "flex_fuel";
		}

		// Hydrogen (Fuel Cell)
		if (/hydrogen|fuel\s*cell|fcev/.test(val)) {
			return "hydrogen";
		}

		// CNG
		if (/cng|compressed\s*natu?ral\s*gas/.test(val)) {
			return "cng";
		}

		// LPG / Propane
		if (/lpg|propane/.test(val)) {
			return "lpg";
		}

		// Bi-Fuel (Gas + something else)
		if (/bi[- ]?fuel/.test(val)) {
			return "bifuel";
		}

		// Fallback
		return "other";
	}

	private _sanitizeFilters(filters: SearchableFields): SearchableFields {
		const cleaned: any = {};

		for (const [key, val] of Object.entries(filters)) {
			if (Array.isArray(val)) {
				const arr = val
					.map((v) => this._sanitizeString(v))
					.filter((v): v is string => !!v)
					.map((v) => v.toLowerCase());
				if (arr.length > 0) cleaned[key] = arr;
			} else if (typeof val === "string") {
				const clean = this._sanitizeString(val)?.toLowerCase();
				if (clean) cleaned[key] = clean;
			} else if (
				val &&
				typeof val === "object" &&
				Object.keys(val).length > 0
			) {
				cleaned[key] = val; // keep comparative ops (year, price, etc.)
			}
		}

		return cleaned;
	}

	private _sanitizeString(value: unknown): string | undefined {
		if (typeof value !== "string") return undefined;
		const trimmed = value.trim();
		if (!trimmed) return undefined;
		if (!/[A-Za-z0-9]/.test(trimmed)) return undefined; // skip junk
		return trimmed;
	}

	private _normalizeSummary(s: any) {
		return {
			make: s.make?.toLowerCase().trim() ?? "",
			model: s.model?.toLowerCase().trim() ?? "",
			trim: s.trim?.toLowerCase().trim() ?? "",
			bodyStyle: s.bodyStyle?.toLowerCase().trim() ?? "",
			driveType: s.driveType?.toLowerCase().trim() ?? "",
			transmission: s.transmission?.toLowerCase().trim() ?? "",
			engineType: s.engine?.toLowerCase().trim() ?? "",
			engineCylinder: s.engineCylinders?.toLowerCase().trim() ?? "",
			fuelType: s.fuel?.type?.toLowerCase().trim() ?? "",
			color: s.color,
			year: s.year ?? null,
			price: s.price?.promo ?? s.price?.sell ?? null,
			odometer: s.odometer ?? null,
			passengers: s.passenger ?? null,
		};
	}

	private _matchStringOrArray(
		value: string | null | undefined,
		filter?: string | string[]
	): boolean {
		if (!filter || (Array.isArray(filter) && filter.length === 0)) return true;
		if (!value) return false;

		const val = value.toLowerCase();
		return Array.isArray(filter)
			? filter.some((f) => val.includes(f.toLowerCase()))
			: val.includes(filter.toLowerCase());
	}

	private _matchComparative(
		value: number | null | undefined,
		ops?: ComparativeOps
	): boolean {
		if (!ops || Object.keys(ops).length === 0) return true;
		if (value == null) return false;
		if (ops.eq !== undefined && value !== ops.eq) return false;
		if (ops.lt !== undefined && value >= ops.lt) return false;
		if (ops.gt !== undefined && value <= ops.gt) return false;
		return true;
	}
}

async function storePlugin(fastify: FastifyInstance) {
	const store = new StoreService({
		logger: fastify.log,
		cacheManager: fastify.cache,
		baseUrl: fastify.config.INVENTORY_URL,
	});

	fastify.decorate("store", store);
}

export default fp(storePlugin, {
	name: "store_service",
	dependencies: ["cache_manager"],
	decorators: { fastify: ["cache"] },
});

declare module "fastify" {
	interface FastifyInstance {
		store: StoreService;
	}
}
