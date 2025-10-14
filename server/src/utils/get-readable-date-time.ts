/**
 * Creates a readable date and time string
 * @returns {string} Formatted date string
 */
export function getReadableDateTime() {
	const now = new Date();
	const readable = now.toLocaleString("en-US", {
		weekday: "short", // "Mon"
		year: "numeric", // "2025"
		month: "long", // "September"
		day: "numeric", // "13"
		hour: "2-digit", // "03"
		minute: "2-digit", // "12"
		second: "2-digit", // "45"
	});
	// console.log(readable);
	// Example: "Sat, September 13, 2025, 03:12:45 PM"
	return readable;
}
