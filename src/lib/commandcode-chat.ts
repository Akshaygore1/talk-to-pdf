import { env } from "@/lib/env";

const COMMANDCODE_GENERATE_URL = "https://api.commandcode.ai/alpha/generate";

type CommandCodeMessage = {
  role: "user" | "assistant" | "system";
  content: string;
};

type CommandCodeGenerateMessage = {
  role: "user" | "assistant";
  content: Array<{
    type: "text";
    text: string;
  }>;
};

interface StreamCommandCodeChatOptions {
  messages: CommandCodeMessage[];
  onTextDelta: (text: string) => void;
}

interface ParsedStreamEvent {
  event: string;
  done: boolean;
  raw: string;
  json?: unknown;
}

function extractText(value: unknown): string {
  if (!value) {
    return "";
  }

  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(extractText).join("");
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;

    if (typeof record.text === "string") {
      return record.text;
    }

    if (typeof record.content === "string") {
      return record.content;
    }

    if (Array.isArray(record.content)) {
      return record.content.map(extractText).join("");
    }

    if (record.delta) {
      return extractText(record.delta);
    }

    if (record.message) {
      return extractText(record.message);
    }

    if (record.choices) {
      return extractText(record.choices);
    }
  }

  return "";
}

function parseSseBlock(block: string): ParsedStreamEvent | null {
  const lines = block
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean);

  let event = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
      continue;
    }

    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  const rawData = dataLines.join("\n");
  if (!rawData) {
    return null;
  }

  if (rawData === "[DONE]") {
    return { event, done: true, raw: rawData };
  }

  try {
    return { event, done: false, raw: rawData, json: JSON.parse(rawData) };
  } catch {
    return { event, done: false, raw: rawData };
  }
}

function parseLineBlock(line: string): ParsedStreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed === "[DONE]") {
    return { event: "message", done: true, raw: trimmed };
  }

  try {
    return {
      event: "message",
      done: false,
      raw: trimmed,
      json: JSON.parse(trimmed),
    };
  } catch {
    return { event: "message", done: false, raw: trimmed };
  }
}

function extractStreamText(payload: unknown): string {
  if (!payload || typeof payload !== "object") {
    return "";
  }

  const record = payload as Record<string, unknown>;
  if (record.type === "text-delta" && typeof record.text === "string") {
    return record.text;
  }

  if (Array.isArray(record.choices)) {
    return record.choices
      .map((choice) => {
        if (!choice || typeof choice !== "object") {
          return "";
        }

        const choiceRecord = choice as Record<string, unknown>;
        if (choiceRecord.delta) {
          return extractText(choiceRecord.delta);
        }

        if (choiceRecord.message) {
          return extractText(choiceRecord.message);
        }

        return extractText(choiceRecord);
      })
      .join("");
  }

  return extractText(payload);
}

function createRequestOptions(messages: CommandCodeMessage[]): RequestInit {
  const normalizedMessages = normalizeMessages(messages);

  return {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.CMD_API_KEY}`,
      accept: "text/event-stream, application/json",
      "content-type": "application/json",
      "x-cli-environment": "production",
      "x-command-code-version": "0.32.3",
      "x-co-flag": "false",
      "x-project-slug": "users-akshay",
      "x-taste-learning": "true",
    },
    body: JSON.stringify({
      memory: "",
      config: {
        workingDir: process.cwd(),
        date: new Date().toISOString().slice(0, 10),
        environment: `darwin-arm64, Node.js ${process.version}`,
        structure: [],
        isGitRepo: false,
        currentBranch: "",
        mainBranch: "",
        gitStatus: "",
        recentCommits: [],
      },
      params: {
        model: env.CMD_MODEL,
        stream: true,
        messages: normalizedMessages,
      },
    }),
  };
}

function normalizeMessages(
  messages: CommandCodeMessage[],
): CommandCodeGenerateMessage[] {
  const normalized: CommandCodeGenerateMessage[] = [];
  let pendingSystemText = "";

  for (const message of messages) {
    if (!message.content.trim()) {
      continue;
    }

    if (message.role === "system") {
      pendingSystemText = pendingSystemText
        ? `${pendingSystemText}\n\n${message.content.trim()}`
        : message.content.trim();
      continue;
    }

    const role = message.role === "assistant" ? "assistant" : "user";
    const text =
      role === "user" && pendingSystemText
        ? `${pendingSystemText}\n\n${message.content.trim()}`
        : message.content.trim();

    pendingSystemText = "";
    normalized.push({
      role,
      content: [{ type: "text", text }],
    });
  }

  if (pendingSystemText) {
    normalized.unshift({
      role: "user",
      content: [{ type: "text", text: pendingSystemText }],
    });
  }

  return normalized;
}

function processParsedEvent(
  parsed: ParsedStreamEvent,
  onTextDelta: (text: string) => void,
): boolean {
  if (parsed.done) {
    return true;
  }

  const text = extractStreamText(parsed.json);
  if (text) {
    onTextDelta(text);
  }

  return false;
}

async function readSseResponse(
  response: Response,
  onTextDelta: (text: string) => void,
): Promise<void> {
  if (!response.body) {
    throw new Error("Response body is empty.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawSse = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    if (!sawSse && /(?:^|\n)(?:event|data):/m.test(buffer)) {
      sawSse = true;
    }

    if (sawSse) {
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";

      for (const block of blocks) {
        const parsed = parseSseBlock(block);
        if (parsed && processParsedEvent(parsed, onTextDelta)) {
          return;
        }
      }

      continue;
    }

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const parsed = parseLineBlock(line);
      if (parsed && processParsedEvent(parsed, onTextDelta)) {
        return;
      }
    }
  }

  buffer += decoder.decode();
  const finalChunks = sawSse ? buffer.split(/\r?\n\r?\n/) : buffer.split(/\r?\n/);

  for (const chunk of finalChunks) {
    const parsed = sawSse ? parseSseBlock(chunk) : parseLineBlock(chunk);
    if (parsed && processParsedEvent(parsed, onTextDelta)) {
      return;
    }
  }
}

export async function streamCommandCodeChat({
  messages,
  onTextDelta,
}: StreamCommandCodeChatOptions): Promise<void> {
  const response = await fetch(
    COMMANDCODE_GENERATE_URL,
    createRequestOptions(messages),
  );

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Request failed: ${response.status} ${response.statusText}\n${errorText}`,
    );
  }

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream")) {
    const payload = await response
      .json()
      .catch(async () => ({ raw: await response.text() }));
    const text = extractStreamText(payload);
    if (text) {
      onTextDelta(text);
      return;
    }

    throw new Error("Expected a streaming response from CommandCode.");
  }

  await readSseResponse(response, onTextDelta);
}
