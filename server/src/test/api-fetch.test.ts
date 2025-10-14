import { StoreService } from "../plugins/store.js";
import { CacheManager } from "../plugins/cache-manager.js";

const client = await CacheManager.start({
	logger: console,
});

const baseUrl =
	"http://hillz-opensearch-alb-2079356620.ca-central-1.elb.amazonaws.com/opensearch/amplify/vehicle/";

const store = new StoreService({
	logger: console,
	cacheManager: client,
	baseUrl,
});

// const overview = await store.inventoryOverview("www.curvemotors.ca");
// if (overview) {
// 	console.log("--- DONE");
// 	console.log(overview);
// 	console.log("--- CHAR Count");
// 	console.log(JSON.stringify(overview, null, 2).length);
// }

const searchResults = await store.searchInventory("www.curvemotors.ca", {
	make: ["bmw"],
	model: ["", "/"],
	color: [],
	trim: [],
	fuelType: [],
	year: {},
	price: {
		lt: 40000,
		gt: 30000,
	},
	odometer: {},
	features: [],
});
// let context =
// 	"| Price  | Year | Model   | Trim | Odometer | BodyStyle | Drive | Cyl | Trans | Color |";
// if (searchResults) {
// 	for (const [key, val] of Object.entries(searchResults)) {
// 		context += `\n\n## ${key.toUpperCase()}\n${val.join("\n")}`;
// 	}
// }

console.log(searchResults);

// const exactMatch = await store.getByVin(
// 	"www.curvemotors.ca",
// 	"3N6CM0KN9KK706869"
// );
// console.log("EXACT MATCH");
// console.log(exactMatch);
// const url =
// 	"http://hillz-opensearch-alb-2079356620.ca-central-1.elb.amazonaws.com/opensearch/amplify/vehicle/www.curvemotors.ca";
// const store = new StoreService({ logger: console,  });

// const raw = await store.fetchRaw(url);
// const rawCars = await store.parseCars(raw);
// const cars = store.normalizeCars(rawCars);
// const { oldFilters, perModelFilters, thirdApproach } =
// 	store.extractFilters(cars);

// console.log("\n\n======= OLD ======\n\n");
// // console.log(oldFilters);
// console.log(`length: ${JSON.stringify(oldFilters, null, 2).length}`);
// console.log("\n\n======= second approach ======\n\n");
// // console.log(JSON.stringify(perModelFilters, null, 2));
// console.log(`length: ${JSON.stringify(perModelFilters, null, 2).length}`);

// console.log("\n\n======= Third approach ======\n\n");
// // console.log(JSON.stringify(perModelFilters, null, 2));
// console.log(`length: ${JSON.stringify(thirdApproach, null, 2).length}`);

// console.log("--- most accurate ---");
// let context =
// 	"| Price  | Year | Model   | Trim | Odometer | BodyStyle | Drive | Cyl | Trans | Color |";
// for (const [key, val] of Object.entries(thirdApproach)) {
// 	context += `\n\n## ${key.toUpperCase()}\n${val.join("\n")}`;
// }
// console.log(context.length);
// console.log(context);
