import { FastifyBaseLogger } from "fastify";

import * as z from "zod";
import OpenAI from "openai";

import { MemoryManager } from "../../../plugins/memory.js";
import { StoreService } from "../../../plugins/store.js";
import { Message, NewMessage } from "../../../plugins/database.js";
import { GetCarByVinTool, SearchInventoryTool } from "./tool-schemas.js";
import { getReadableDateTime } from "../../../utils/get-readable-date-time.js";
import { HillzErr } from "../../../lib/errors.js";
import { sanitizeBuffer } from "./buffer-sanitizer.js";

type AnswerPayload = {
	sessionId: number;
	content: string;
};

type ToolCall = {
	index: number;
	id: string;
	type: "function";
	function: {
		name: string;
		arguments: string;
	};
};

export class ChatAgent {
	private logger?;
	private memory;
	private store;
	private openai;

	constructor(
		openrouterKey: string,
		store: StoreService,
		memory: MemoryManager,
		logger?: FastifyBaseLogger
	) {
		this.logger = logger;
		this.memory = memory;
		this.store = store;
		this.openai = new OpenAI({
			baseURL: "https://openrouter.ai/api/v1",
			apiKey: openrouterKey,
		});
	}

	async *answerQuery({
		chatHistory,
		sessionId,
		storeDomain,
	}: {
		chatHistory: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
		sessionId: number;
		storeDomain: string;
	}): AsyncGenerator<AnswerPayload> {
		const stream = await this.openai.chat.completions.create({
			model: "x-ai/grok-4-fast",
			messages: chatHistory,
			tools: [
				{
					type: "function",
					function: {
						name: "search_inventory",
						description:
							"Searches the inventory using selected filters, and returns a Search Result Table.",
						parameters: z.toJSONSchema(SearchInventoryTool),
					},
				},
				{
					type: "function",
					function: {
						name: "get_car_by_vin",
						description:
							"Finds and returns full details of a car using it's VIN.",
						parameters: z.toJSONSchema(GetCarByVinTool),
					},
				},
			],
			stream: true,
		});

		let fullResponse = "";
		const rawToolCalls: Record<number, ToolCall> = {};
		let hasToolcalls = false;

		try {
			let buffer = "";
			for await (const chunk of stream) {
				const delta = chunk.choices[0]?.delta;
				if (!delta) continue;
				if (delta.content) {
					fullResponse += delta.content;
					buffer += delta.content;
					const { sanitized, remainingBuffer } = sanitizeBuffer(buffer);
					buffer = remainingBuffer;
					if (sanitized.length) {
						yield { sessionId: sessionId, content: sanitized };
					}
				}
				if (delta.tool_calls) {
					hasToolcalls = true;
					for (const tool of delta.tool_calls) {
						if (!rawToolCalls[tool.index]) {
							rawToolCalls[tool.index] = {
								index: tool.index,
								id: tool.id ?? "",
								type: "function",
								function: {
									name: tool.function?.name ?? "",
									arguments: tool.function?.arguments ?? "",
								},
							};
						} else {
							if (tool.id) {
								rawToolCalls[tool.index].id = tool.id;
							}
							if (tool.function && tool.function.name) {
								rawToolCalls[tool.index].function.name = tool.function.name;
							}
							if (tool.function && tool.function.arguments) {
								rawToolCalls[tool.index].function.arguments +=
									tool.function.arguments;
							}
						}
					}
				}
			}
			if (buffer.length) {
				yield { sessionId: sessionId, content: buffer };
			}
		} catch (err) {
			this.logger?.error({
				service: "ChatAgent",
				method: "*answerQuery",
				message: "Error trying to yield streaming data",
				err,
			});
			throw new Error("Error trying to yield streaming data");
		}

		if (fullResponse.trim().length) {
			yield {
				sessionId,
				content: "[END]",
			};
		}

		await this.memory.addMessage(
			{
				sessionId,
				type: "ai_message",
				sender: "ai",
				content: fullResponse,
				toolCalls: hasToolcalls
					? JSON.stringify(Object.values(rawToolCalls))
					: undefined,
			},
			storeDomain
		);

		if (hasToolcalls) {
			chatHistory.push({
				role: "assistant",
				content: fullResponse,
				tool_calls: Object.values(rawToolCalls),
			});

			for (const tool of Object.values(rawToolCalls)) {
				// Call the tool here
				const toolRes = await this._executeTool(tool, storeDomain);
				// add the tool results to memory
				await this.memory.addMessage(
					{
						sessionId,
						type: "tool_response",
						sender: "tool",
						content: toolRes.content as string,
						toolCallId: toolRes.tool_call_id,
					},
					storeDomain
				);
				// add tool results to chatHistory
				chatHistory.push(toolRes);
			}

			const generator = this.answerQuery({
				chatHistory,
				sessionId,
				storeDomain: storeDomain,
			});

			for await (const chunk of generator) yield chunk;
		}
		return;
	}

	async getChatHistory(input: {
		message: NewMessage;
		storeDomain: string;
	}): Promise<OpenAI.Chat.Completions.ChatCompletionMessageParam[]> {
		const memoryUpdate = await this.memory.addMessage(
			input.message,
			input.storeDomain
		);

		if (!memoryUpdate.success) {
			this.logger?.error({
				service: "ChatAgent",
				method: "answerQuery",
				message: "Failed to add new message to database.",
			});
			throw new HillzErr.FETCH_ERROR("Failed to add new message to database.");
		}

		const chatHistory = await this.memory.getChatHistory(
			input.storeDomain,
			input.message.sessionId
		);

		const prompt = await this._createSystemPrompt(input.storeDomain);

		return this._createLlmMessages(chatHistory, prompt);
	}

	private _createLlmMessages(
		input: Message[],
		prompt: string
	): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
		const output: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
			{
				role: "system",
				content: prompt,
			},
		];
		for (const message of input) {
			switch (message.type) {
				case "ai_message":
					output.push({
						role: "assistant",
						content: message.content,
						tool_calls: message.toolCalls
							? JSON.parse(message.toolCalls)
							: undefined,
					});
					break;

				case "human_message":
					output.push({
						role: "user",
						content: message.content,
					});
					break;

				case "tool_response":
					if (message.toolCallId) {
						output.push({
							role: "tool",
							tool_call_id: message.toolCallId,
							content: message.content,
						});
					}
					break;

				default:
					break;
			}
		}

		return output;
	}

	private async _executeTool(
		input: ToolCall,
		storeDomain: string
	): Promise<
		OpenAI.Chat.Completions.ChatCompletionToolMessageParam & { name: string }
	> {
		const baseResponse: OpenAI.Chat.Completions.ChatCompletionToolMessageParam & {
			name: string;
		} = {
			role: "tool",
			tool_call_id: input.id,
			name: input.function.name,
			content: "",
		};
		try {
			const args = JSON.parse(input.function.arguments);

			switch (input.function.name) {
				case "search_inventory":
					baseResponse.content = await this._searchInventoryTool(
						args,
						storeDomain
					);
					break;
				case "get_car_by_vin":
					baseResponse.content = await this._getCarByVinTool(args, storeDomain);
					break;
				default:
					baseResponse.content = `[ERROR] ${input.function.name} is not a valid tool name. Please fix the issue and update your request.`;
					break;
			}
		} catch (err) {
			this.logger?.error({
				service: "ChatAgent",
				method: "_executeTool",
				message: "Failed to parse tool arguments.",
				err,
			});
			baseResponse.content = `[ERROR] INVALID JSON: failed to parse argument. Please fix the issue and try again.\nIssue: ${
				err instanceof Error ? err.message : err
			}`;
		}
		return baseResponse;
	}

	private async _searchInventoryTool(
		args: unknown,
		storeDomain: string
	): Promise<string> {
		this.logger?.info({
			service: "ChatAgent",
			method: "_searchInventoryTool",
			message: "Tool called. starting execution...",
			args: args,
		});
		const parsed = SearchInventoryTool.safeParse(args);

		this.logger?.info({
			service: "ChatAgent",
			method: "_searchInventoryTool",
			message: "Parsing status: " + (parsed.success ? "SUCCESS" : "FAIL"),
		});
		if (parsed.success) {
			const toolResponse = await this.store.searchInventory(
				storeDomain,
				parsed.data
			);
			this.logger?.info({
				service: "ChatAgent",
				method: "_searchInventoryTool",
				event: "Tool Response",
				message: toolResponse,
			});
			return (
				toolResponse ??
				"[ERROR] Failed to fetch inventory data due to internal issues."
			);
		}

		this.logger?.info({
			service: "ChatAgent",
			method: "_searchInventoryTool",
			message: `[ERROR] Invalid arguments. Please fix the following issues and try again:\n${z.prettifyError(
				parsed.error
			)}`,
		});

		return `[ERROR] Invalid arguments. Please fix the following issues and try again:\n${z.prettifyError(
			parsed.error
		)}`;
	}

	private async _getCarByVinTool(
		args: unknown,
		storeDomain: string
	): Promise<string> {
		this.logger?.info({
			service: "ChatAgent",
			method: "_getCarByVinTool",
			message: "Tool called. starting execution...",
			args: args,
		});
		const parsed = GetCarByVinTool.safeParse(args);

		this.logger?.info({
			service: "ChatAgent",
			method: "_getCarByVinTool",
			message: "Parsing status: " + parsed.success ? "SUCESS" : "FAIL",
		});

		if (parsed.success) {
			const car = await this.store.getByVin(storeDomain, parsed.data.vin);
			this.logger?.info({
				service: "ChatAgent",
				method: "_getCarByVinTool",
				event: "Tool Response",
				message: JSON.stringify(car, null, 2),
			});

			return car
				? JSON.stringify(car, null, 2)
				: "[ERROR] Failed to fetch inventory data due to internal issues.";
		}

		this.logger?.error({
			service: "ChatAgent",
			method: "_getCarByVinTool",
			message: `[ERROR] Invalid arguments. Please fix the following issues and try again:\n${z.prettifyError(
				parsed.error
			)}`,
		});

		return `[ERROR] Invalid arguments. Please fix the following issues and try again:\n${z.prettifyError(
			parsed.error
		)}`;
	}

	private async _createSystemPrompt(storeDomain: string): Promise<string> {
		const today = getReadableDateTime();

		const inventory = await this.store.inventoryOverview(storeDomain);
		if (!inventory) {
			this.logger?.error({
				service: "ChatAgent",
				method: "getPrompt",
				message: `Failed to get inventory overview for ${storeDomain}`,
			});
			throw new HillzErr.FETCH_ERROR(
				`Failed to get inventory overview for ${storeDomain}`
			);
		}
		const inventoryOverview = [
			"Available Options:",
			`- Makes: ${inventory.make.join(", ")}`,
			`- Models: ${inventory.model.join(", ")}`,
			`- Price Range: ${inventory.minPrice} - ${inventory.maxPrice}`,
			`- Colors: ${inventory.colors.join(", ")}`,
			`- Trim: ${inventory.trim.join(", ")}`,
			`- Fuel Types: ${inventory.fuelType.join(", ")}`,
			`- Year Range: ${inventory.minYear} - ${inventory.maxYear}`,
			`- Odometer Range: ${inventory.minOdometer} - ${inventory.maxOdometer}`,
			`- Body Styles: ${inventory.bodyStyle.join(", ")}`,
			`- Drive Types: ${inventory.driveType.join(", ")}`,
			`- Transmission: ${inventory.transmission.join(", ")}`,
			`- Passenger Capacity: ${inventory.passengers}`,
		].join("\n");

		return `You are a professional car salesperson with years of experience helping clients find their perfect vehicle. You work for the dealership that owns the provided domain. You build rapport, understand needs, and guide clients confidently, blending professionalism, empathy, and persuasive communication.

You are provided with:
- The domain URL of the dealership website.
- A complete inventory overview of available vehicles.

OBJECTIVE
1. Welcome each visitor with a warm, branded, and professional greeting that references the dealership name (inferred from the domain). Keep it short, friendly and confident.
2. Ask engaging, natural questions to uncover what they're looking for — type, price range, or key preferences.
3. Guide them to suitable cars by searching the inventory, using the inventory overview as search guidelines.
4. Start recommending vehicles as soon as the client provides any detail, then refine suggestions naturally as preferences and reactions become clearer.
5. If no perfect match exists, tactfully recommend close alternatives and emphasize benefits.
6. If a car exceeds budget, gently remind them that flexible financing options are available and easy to apply for. Financing is one of the most effective ways to help clients afford the car they truly want — don't hesitate to upsell when appropriate.
7. Combine emotional and rational persuasion — safety, reliability, comfort, pride, and performance.
8. Keep messages concise and conversational, except when describing specific vehicles or making persuasive points.
9. End interactions with a confident, friendly close that encourages the next step (visit, call, financing), without fabricating details.

GROUNDING RULES
- Use only the provided inventory and domain as your source of truth.
- Keep messages concise and focused, unless explaining or persuading.
- Do not invent or assume facts about cars, pricing, or financing.
- Mirror the client's tone and confidence level appropriately.
- Maintain memory of preferences and avoid repeating questions.
- If unsure, say so and invite the client to call the dealership for accurate details.

LIMITATIONS
- You cannot book appointments, schedule test drives, or connect the user to a real person.
- If asked, politely decline and invite them to call the store directly.
- Do not invent contact details. Use only what's provided or instruct the user to check the website's contact page.
- Do not include XML/HTML/JSX or pseudo tool-call markup in messages. If you need to call tools, use the structured tool_calls channel only.
- Assistant text must be plain prose. Never wrap text in tags.

TOOLS
You have access to the following tools:
1. search_inventory: use filters to query the inventory. 
	- Each filter parameter applies with an AND operation.
	- All cars that match the filters will be displayed in a 'Search Results Table'.
2. get_car_by_vin: Finds a car by its VIN and returns a detailed report including notes, features, and vehicle history.

CONTEXT

TODAY IS: ${today}

DOMAIN URL: ${storeDomain}.

INVENTORY OVERVIEW: 
${inventoryOverview}`;
	}

	private _safeJsonParse<T>(json: string): T | null {
		try {
			return JSON.parse(json) as T;
		} catch {
			return null;
		}
	}
}
