export type FuelType =
	| "gasoline"
	| "diesel"
	| "electric"
	| "hybrid"
	| "plug_in_hybrid"
	| "flex_fuel"
	| "hydrogen"
	| "cng"
	| "lpg"
	| "bifuel"
	| "other";

type CarSummary = {
	vin: string;
	year: number;
	make: string;
	model: string;
	trim?: string | null | undefined;
	price: {
		sell: number;
		promo: number | null | undefined;
		cash: number | null | undefined;
	};
	fuel: {
		type: FuelType;
		unit?: string | null | undefined;
		hwy?: string | null | undefined;
		city?: string | null | undefined;
	};
	color: {
		interior?: string | null | undefined;
		exterior?: string | null | undefined;
	};
	odometer?: number | null | null;
	odometerHour?: number | null | null;
	bodyStyle?: string | null | null;
	driveType?: string | null | null;
	transmission?: string | null | null;
	engineCylinders?: string | null | null;
	engine?: string | null | undefined;
	bedLength?: string | null | undefined;
	passenger?: number | null | undefined;
	doors?: number | null | undefined;
};

type CarFeatures = {
	exterior: string[];
	interior: string[];
	entertainment: string[];
	safety: string[];
	mechanical: string[];
	moreOptions: string[];
	disclaimer: string | null;
	disclosure: string | null;
	comments: string | null;
	tags: string[];
};

export type TCar = {
	summary: CarSummary;
	details: CarFeatures;
};

export type RawInventoryData = {
	cars: {
		current: RawCarInfo[];
		sold: RawCarInfo[];
		comingsoon: RawCarInfo[];
		pending: RawCarInfo[];
	};
};

type RawCarInfo = {
	id: number;
	stock_no_cast: number;
	in_service: number;
	stock_NO: string;
	sell_price: number;
	frk_dealership_id: number;
	Vehicle: {
		city_fuel: string;
		standard: {
			EXTERIOR: string[];
			ENTERTAINMENT: string[];
			SAFETY: string[];
			INTERIOR: string[];
			MECHANICAL: string[];
		};
		Transmission: {
			name: string;
			id: number | null;
		};
		trim: string;
		carfax_link: string;
		fuel_capacity: string | number | null;
		vin_number: string;
		carfax_pdf: unknown | null;
		model: string;
		fuel_type: string;
		make: string;
		drive_type: string;
		interior_color: {
			code: string;
			name: string;
			id: number | null;
		};
		model_year: number;
		body_style: string;
		fuel_unit: string;
		hwy_fuel: string;
		engine_cylinders: string;
		doors: number;
		engine_type: string;
		passenger: number;
		exterior_color: {
			code: string;
			name: string;
			id: number | null;
		};
		BodyStyle: {
			name: string;
			id: number | null;
		};
		engine_size: string;
		cover_image: string;
		more_option: string[];
		disclaimer: string;
		disclosure: string;
		odometer_hour: number | null;
		odometer: number | null;
		tags: string[];
		bed_length: string;
		special_price: number;
		comment: string;
		cash_price: number | null;
	};
};

export type FilterableCarOptions = {
	maxPrice: undefined | number;
	minPrice: undefined | number;
	make: string[];
	model: string[];
	colors: string[];
	trim: string[];
	fuelType: FuelType[];
	maxYear: undefined | number;
	minYear: undefined | number;
	minOdometer: undefined | number;
	maxOdometer: undefined | number;
	bodyStyle: string[];
	driveType: string[];
	transmission: string[];
	engineCylinder: string[];
	engineType: string[];
	passengers: number[];
};

export type TInventory = {
	cars: TCar[];
	filters: FilterableCarOptions;
};

/**
 * Generic inventory return type for tools/APIs that need Record format
 */
// export interface GenericInventoryData {
// 	inventory: Array<Record<string, unknown>>;
// 	meta: Record<string, string[] | number[] | number>;
// }

/**
 * Typed inventory return type for internal use
 */
// export interface TypedInventoryData {
// 	inventory: Vehicle[];
// 	meta: InventoryMetadata;
// }
