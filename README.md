# Local RAG

Production-ready, local-first RAG over PDFs. Tables are preserved verbatim so queries like "Q3 revenue" return exact figures, not paraphrases.

## Stack

- **Next.js 15** (App Router) + **TypeScript** + **React 19**
- **CommandCode Provider API** (`deepseek/deepseek-v4-pro`) for streaming chat
- **Qdrant 1.12** in Docker for vector storage
- **OpenAI Embeddings** (`text-embedding-3-small`) for vector search
- **pdfjs-dist** for PDF parsing + custom y-coordinate table detector
- **Vercel AI SDK** for streaming chat

## Quick start

```bash
# 1. Configure env
cp .env.example .env.local
#   → set CMD_API_KEY for CommandCode chat
#   → set OPENAI_API_KEY for embeddings

# 2. Start Qdrant
docker compose up -d

# 3. Install deps
npm install

# 4. Run
npm run dev
#   → http://localhost:3000
```

Chat calls use the CommandCode Provider API, so running the app requires network access and a valid `CMD_API_KEY`.
Embedding calls still use the OpenAI API, so ingesting and retrieving documents require a valid `OPENAI_API_KEY`.
If you are switching from an older embedding configuration, use a new Qdrant collection or recreate the old one, then re-ingest documents.

## Usage

**UI:** drag a PDF into the "Ingest PDF" box, then ask questions in the chat. The Sources panel on the right shows retrieved chunks with their table/text badges and page numbers.

**CLI:**
```bash
npm run ingest -- ./samples/q3-report.pdf
```

## How it works

1. **Ingest:** PDF → pdfjs-dist text items with coordinates → y-coordinate table detector splits pages into narrative/table segments → chunker keeps tables as one chunk, splits narrative with overlap, prefixes tables with the preceding 200 chars of prose → OpenAI embeddings (batched) → Qdrant upsert with `{ documentId, type, page, text, markdown }` payload.

2. **Query:** user question → OpenAI embedding → Qdrant cosine search (top-K, optional `documentId` filter, score threshold 0.2) → build prompt with sources → stream CommandCode/DeepSeek response with sources shipped as a data part before the answer.

3. **Tables stay exact** because pdfjs-dist returns the *actual glyph strings* from the PDF — we never OCR, never round, never re-tokenize. The y-coordinate heuristic groups cells into rows by alignment, then clusters x-positions to find column anchors. Numbers come from the source PDF byte-for-byte.

## Environment

| Var | Default | Notes |
|---|---|---|
| `CMD_API_KEY` | (required) | CommandCode API key for chat |
| `CMD_BASE_URL` | `https://api.commandcode.ai/provider/v1` | CommandCode OpenAI-compatible provider base URL |
| `CMD_MODEL` | `deepseek/deepseek-v4-pro` | CommandCode model id for answers |
| `OPENAI_API_KEY` | (required) | OpenAI API key for embeddings |
| `QDRANT_URL` | `http://localhost:6333` | matches docker-compose |
| `QDRANT_COLLECTION` | `documents_openai_embedding_3_small` | new collection; re-ingest documents after switching models |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | OpenAI embedding model |
| `EMBEDDING_BATCH_SIZE` | `32` | OpenAI embedding request batch size |
| `EMBEDDING_DIM` | `1536` | OpenAI embedding dimensionality |
| `CHUNK_SIZE` | `800` | narrative characters |
| `CHUNK_OVERLAP` | `150` | narrative overlap |
| `TOP_K` | `8` | retrieval depth |
| `LOG_LEVEL` | `info` | `debug` for verbose |

## Known limitations

- **Digital text PDFs only.** No OCR for scanned/image-only PDFs.
- **Tables spanning page breaks** are split per page.
- **No auth** on Qdrant or the app. Local use only.
- **Single-user.** No `userId` filtering on the Qdrant collection.

## Architecture

```
src/
├── app/
│   ├── api/
│   │   ├── chat/route.ts       # streaming LLM answer + sources
│   │   └── ingest/route.ts     # multipart PDF upload
│   ├── layout.tsx
│   ├── page.tsx                # <Chat/> + <IngestPanel/>
│   └── globals.css
├── components/
│   ├── Chat.tsx                # useChat with data-stream protocol
│   ├── IngestPanel.tsx         # file picker
│   └── SourcesPanel.tsx        # retrieved chunks (text + table)
└── lib/
    ├── env.ts                  # Zod-validated env (fail-fast)
    ├── logger.ts               # structured JSON logger
    ├── embeddings.ts           # OpenAI embeddings
    ├── qdrant.ts               # client + ensureCollection
    ├── pdf/
    │   ├── extractor.ts        # pdfjs-dist text + coords
    │   ├── table-detector.ts   # y-coordinate alignment heuristic
    │   └── text-cleaner.ts     # de-hyphenation, whitespace
    ├── chunking/
    │   ├── chunker.ts          # tables=1 chunk, narrative split+overlap
    │   └── types.ts            # discriminated union
    └── rag/
        ├── ingest.ts           # extract → chunk → embed → upsert
        ├── retrieve.ts         # embed query → Qdrant search
        ├── prompt.ts           # numerical-precision prompt
        └── types.ts
```
