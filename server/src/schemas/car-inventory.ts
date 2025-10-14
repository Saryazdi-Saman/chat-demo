import * as z from "zod";

const RawVehicleSchema = z.object({
	city_fuel: z.string().nullish(),
	standard: z
		.object({
			EXTERIOR: z.array(z.string()).default([]),
			ENTERTAINMENT: z.array(z.string()).default([]),
			SAFETY: z.array(z.string()).default([]),
			INTERIOR: z.array(z.string()).default([]),
			MECHANICAL: z.array(z.string()).default([]),
		})
		.nullish()
		.default({
			ENTERTAINMENT: [],
			EXTERIOR: [],
			SAFETY: [],
			INTERIOR: [],
			MECHANICAL: [],
		}),
	Transmission: z
		.object({
			name: z.string(),
			id: z.number().nullable(),
		})
		.nullish(),
	trim: z.string().nullish(),
	carfax_link: z.string().nullish(),
	fuel_capacity: z.string().nullish(),
	vin_number: z.string(),
	carfax_pdf: z.unknown().nullish(),
	model: z.string().trim().min(1),
	fuel_type: z.string().nullish(),
	make: z.string().trim().toLowerCase().min(1),
	drive_type: z.string().nullish(),
	interior_color: z
		.object({
			name: z.string(),
		})
		.nullish(),
	model_year: z.coerce.number().gt(1900),
	body_style: z.string().nullish(),
	fuel_unit: z.string().nullish(),
	hwy_fuel: z.string().nullish(),
	engine_cylinders: z.string().nullish(),
	doors: z.coerce.number().nullish(),
	engine_type: z.string().nullish(),
	passenger: z.coerce.number().nullish(),
	exterior_color: z
		.object({
			name: z.string(),
		})
		.nullish(),
	BodyStyle: z
		.object({
			name: z.string(),
		})
		.nullish(),
	engine_size: z.string().nullish(),
});

export const RawCarSchema = z
	.object({
		id: z.coerce.string(),
		in_service: z.number().nullish(),
		stock_no_cast: z.number().nullish(),
		stock_NO: z.string().nullish(),
		is_non_passenger_vehicle: z.number().nullish(),
		sell_price: z.number().gt(100),
		frk_dealership_id: z.number(),
		is_certified: z.number().nullish(),

		in_transit: z.number().nullish(),
		in_lease: z.number().nullish(),
		is_comming_soon: z.boolean().nullish(),
		frk_inventory_condition_type: z.number().nullish(),
		odometer_type: z.number().nullish(),
		warranty: z.string().nullish(),
		more_option: z.array(z.string()),
		disclaimer: z.string().trim().nullish(),
		disclosure: z.string().nullish(),
		odometer_hour: z.number().nullish(),
		odometer: z.number().nullish(),
		tags: z.array(z.string()),
		is_classic: z.number().nullish(),
		bed_length: z.string().trim().nullish(),
		special_price: z.number().nullish(),
		is_it_special: z.number().nullish(),
		comment: z.string(),
		cash_price: z.number().nullish(),

		Vehicle: RawVehicleSchema,
	})
	.strip();
export type RawCar = z.infer<typeof RawCarSchema>;
