import { SearchInventoryTool } from "../modules/chat/sevices/tool-schemas.js";
// import { DatabaseManager } from "../plugins/database.js";

// const url = "file:local.db";
// const manager = await DatabaseManager.connect(url, console);

// const sessionId = await manager.createNewSession("www.test.ca", "test");

// if (!sessionId) {
// 	throw new Error("Failed to create session");
// }

// console.log("success creating session");
// console.log(`session id: ${sessionId}`);

// const message = await manager.addMessages({
// 	sessionId,
// 	type: "human_message",
// 	content: "Hello world!",
// 	sender: "admin",
// });

// if (message.success) {
// 	console.log("Successfully registered message!");
// 	console.log(message);
// } else {
// 	throw new Error("Failed to store message");
// }

// const history = await manager.getChatHistory(sessionId);

// if (!history.length) {
// 	throw new Error("No messages in the history!");
// }
// console.log("Successfully retrieved message history!!");
// history.forEach((m) => console.log(m));

const test = SearchInventoryTool.safeParse({
	make: ["bmw"],
	model: [],
	color: [],
	trim: [],
	fuelType: [],
	year: {},
	price: {},
	odometer: {},
	features: [],
});
console.log(test.data);
