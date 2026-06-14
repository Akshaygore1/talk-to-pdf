import { createDataStreamResponse, formatDataStreamPart } from "ai";
import { retrieve } from "@/lib/rag/retrieve";
import { SYSTEM_PROMPT, buildUserPrompt } from "@/lib/rag/prompt";
import { logger } from "@/lib/logger";
import { streamCommandCodeChat } from "@/lib/commandcode-chat";

export const runtime = "nodejs";
export const maxDuration = 60;

interface IncomingMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

interface ChatBody {
  messages: IncomingMessage[];
  documentId?: string;
}

export async function POST(req: Request) {
  let body: ChatBody;
  try {
    body = (await req.json()) as ChatBody;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const last = body.messages?.[body.messages.length - 1];
  if (!last || last.role !== "user" || !last.content?.trim()) {
    return Response.json({ error: "No user message" }, { status: 400 });
  }
  const query = last.content.trim();

  const t0 = Date.now();
  const sources = await retrieve(query, body.documentId);
  logger.info("chat.retrieve", {
    query,
    sources: sources.length,
    ms: Date.now() - t0,
  });

  return createDataStreamResponse({
    execute: async (dataStream) => {
      dataStream.writeData({
        kind: "sources" as const,
        payload: sources.map((s) => {
          const obj: Record<string, string | number> = {
            id: s.id,
            score: s.score,
            type: s.type,
            page: s.page,
            text: s.text,
            documentId: s.documentId,
          };
          if (s.markdown) obj.markdown = s.markdown;
          if (s.filename) obj.filename = s.filename;
          return obj;
        }),
      });
      console.log("SYSTEM_PROMPT", SYSTEM_PROMPT);
      console.log("buildUserPrompt", buildUserPrompt(query, sources));
      await streamCommandCodeChat({
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: buildUserPrompt(query, sources),
          },
        ],
        onTextDelta: (text) => {
          dataStream.write(formatDataStreamPart("text", text));
        },
      });
    },
    onError: (e) => {
      const msg = e instanceof Error ? e.message : "Unknown error";
      logger.error("chat.error", { message: msg });
      return msg;
    },
  });
}
