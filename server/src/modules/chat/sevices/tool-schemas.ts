import * as z from "zod";

const ComparativeOperationsSchema = z.object({
	lt: z
		.optional(z.number())
		.describe(
			"Performs a 'less-than' comparison chek. e.g., lt: 2020 returns true values that are less than 2020."
		),
	gt: z
		.optional(z.number())
		.describe(
			"Performs a 'greater-than' comparison chek. e.g., gt: 1990 returns true values that are greater than 1990."
		),
	eq: z
		.optional(z.number())
		.describe(
			"Performs an equality chek. e.g., eq: 2025 returns true values that are equal to 2025"
		),
});

export const SearchInventoryTool = z
	.object({
		make: z
			.array(z.string())
			.describe(
				"The make of cars to filter cars with. Use all lower case. e.g., 'bmw', 'honda'"
			)
			.default([]),
		model: z
			.array(
				z
					.string()
					.describe(
						"The of the model to filter cars by. Use all lower case. e.g., 'civic', 'x3'"
					)
			)
			.default([]),
		color: z
			.array(z.string())
			.describe(
				"Exterior colors to filter cars by. Use colors available in the inventory overview to filter based on available colors. Use all lower case. e.g., 'blue', 'black'."
			)
			.default([]),
		trim: z
			.array(z.string())
			.describe(
				"Filter cars based on trim. Use trim values provided in inventory overview for accurately filtering by available trims. Use all lower case."
			)
			.default([]),
		fuelType: z
			.array(
				z.enum([
					"gasoline",
					"diesel",
					"electric",
					"hybrid",
					"plug_in_hybrid",
					"flex_fuel",
					"hydrogen",
					"cng",
					"lpg",
					"bifuel",
					"other",
				])
			)
			.describe("List of fuel type to filter cars by.")
			.default([]),

		year: ComparativeOperationsSchema.describe(
			"Filter based on year. Operations are performed with 'AND'. e.g., {lt: 2025, gt: 2020} will return all cars that are made before 2025 'AND' after 2020. Years 2020 and 2025 are excluded."
		),
		price: ComparativeOperationsSchema.describe(
			"Filter based on price. Operations are performed with 'AND'. e.g., {lt: 50_000, gt: 10_000} will return all cars that are cheaper than 50_000 (excluding) 'AND' above 10_000(excluding).Prices are in dollars. e.g., to compare against 20k price range, use 20000 as input"
		),
		odometer: ComparativeOperationsSchema.describe(
			"Filter based on kilometers on the odometer. Operations are performed with 'AND'. e.g., {lt: 100_000, gt: 50_000} will find all cars whose odometer value is in the range of 50_000 and 100_000 (excluding)."
		),
		bodyStyle: z
			.optional(z.string())
			.describe(
				"Finds all cars with a specific body style. e.g., 'suv', 'sedan'. Use all lowercase."
			),
		driveType: z
			.optional(z.string())
			.describe(
				"Finds all cars with the specified drive type. e.g., 'awd', 'fwd'. Use all lowercase."
			),
		transmission: z
			.optional(z.string())
			.describe(
				"Finds all cars with the specified transmission. e.g., 'automatic'"
			),
		passengers: z
			.optional(ComparativeOperationsSchema)
			.describe("Filters cars based on number of passengers a car can carry."),
		features: z
			.array(z.string())
			.describe(
				"Filter cars based on features. Use all lowercase. It performs a regex matching of each value in the list, with all the notes and details available for each car, and returns all cars that have matching strings."
			)
			.default([]),
	})
	.describe(
		"Searches the inventory and returns a table of all cars that pass the filter criterias. All filters are performed with 'AND' operator. Use all lower case for every string filter."
	);

export const GetCarByVinTool = z
	.object({
		vin: z
			.string()
			.describe(
				"The vin of the car to be retrieved. Use exact casing as it appears in the summary table."
			),
	})
	.describe("Retrieves full details of a car using it's vin");
