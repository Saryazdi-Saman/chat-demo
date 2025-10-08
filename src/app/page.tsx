"use client";

import { useState, useRef, useEffect } from "react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    const assistantMessageId = (Date.now() + 1).toString();

    // Create initial assistant message placeholder
    setMessages((prev) => [
      ...prev,
      {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        isStreaming: true,
      },
    ]);

    try {
      const res = await fetch("http://93.127.216.14/api/v1/chat/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({
          message: userMessage.content,
          ...(sessionId && { chat_id: sessionId }),
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error("No readable stream found");
      }

      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let currentMessageContent = "";
      let currentMessageId = assistantMessageId;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const messages = buffer.split("\n\n");
        buffer = messages.pop() || "";

        for (const message of messages) {
          const eventMatch = message.match(/^event: (\w+)/m);
          const dataMatch = message.match(/^data: (.*)$/m);

          if (eventMatch && dataMatch) {
            const event = eventMatch[1];
            const data = dataMatch[1];

            if (event === "message") {
              try {
                const parsed: { sessionId: number; content: string } = JSON.parse(data);

                // Store session ID from first response
                if (!sessionId && parsed.sessionId) {
                  setSessionId(parsed.sessionId);
                }

                // Check if this chunk contains [END] marker
                if (parsed.content.includes("[END]")) {
                  // Remove [END] marker and add final content
                  const cleanContent = parsed.content.replace("[END]", "").trim();
                  currentMessageContent += cleanContent;

                  // Finalize current message
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === currentMessageId
                        ? { ...msg, content: currentMessageContent, isStreaming: false }
                        : msg
                    )
                  );

                  // Prepare for next message bubble
                  currentMessageContent = "";
                  currentMessageId = (Date.now() + Math.random()).toString();

                  // Create new message placeholder for potential follow-up
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: currentMessageId,
                      role: "assistant",
                      content: "",
                      isStreaming: true,
                    },
                  ]);
                } else {
                  // Accumulate content
                  currentMessageContent += parsed.content;

                  // Update current streaming message
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === currentMessageId
                        ? { ...msg, content: currentMessageContent }
                        : msg
                    )
                  );
                }
              } catch (e) {
                console.error("Failed to parse message chunk:", e);
              }
            } else if (event === "done") {
              // Remove any empty streaming messages
              setMessages((prev) =>
                prev.filter((msg) => msg.content.trim() !== "")
              );
              setIsLoading(false);
            } else if (event === "error") {
              throw new Error(data.replace("[ERROR]", ""));
            }
          }
        }
      }
    } catch (err) {
      console.error("Chat error:", err);
      // Remove streaming placeholder and add error message
      setMessages((prev) => [
        ...prev.filter((msg) => !msg.isStreaming),
        {
          id: Date.now().toString(),
          role: "assistant",
          content: `Error: ${err instanceof Error ? err.message : "Unknown error"}`,
        },
      ]);
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <h1 className="text-xl font-semibold text-gray-800">Chat Assistant</h1>
        {sessionId && (
          <p className="text-sm text-gray-500">Session ID: {sessionId}</p>
        )}
      </div>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-500 mt-20">
            <p className="text-lg">Start a conversation</p>
            <p className="text-sm">Send a message to begin chatting</p>
          </div>
        )}

        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${
              message.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[70%] rounded-lg px-4 py-2 ${
                message.role === "user"
                  ? "bg-blue-500 text-white"
                  : "bg-white border border-gray-200 text-gray-800"
              }`}
            >
              <p className="whitespace-pre-wrap break-words">
                {message.content}
                {message.isStreaming && (
                  <span className="inline-block w-2 h-4 ml-1 bg-current animate-pulse" />
                )}
              </p>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Container */}
      <div className="bg-white border-t border-gray-200 px-6 py-4">
        <div className="flex gap-2 items-end">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message..."
            disabled={isLoading}
            rows={1}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed text-gray-900 resize-none min-h-[42px] max-h-[200px] overflow-y-auto"
            style={{
              height: 'auto',
              minHeight: '42px',
              maxHeight: '200px'
            }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = 'auto';
              target.style.height = Math.min(target.scrollHeight, 200) + 'px';
            }}
          />
          <button
            onClick={sendMessage}
            disabled={isLoading || !input.trim()}
            className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
          >
            {isLoading ? "Sending..." : "Send"}
          </button>
        </div>
      </div>
    </div>
  );
}
