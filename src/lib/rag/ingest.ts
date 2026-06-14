import { randomUUID } from 'crypto';
import { extractPdf } from '../pdf/extractor';
import { chunkPages } from '../chunking/chunker';
import { embedTexts } from '../embeddings';
import { qdrant, ensureCollection } from '../qdrant';
import { env } from '../env';
import { logger } from '../logger';

export interface IngestResult {
  documentId: string;
  filename: string;
  pages: number;
  chunks: number;
  tables: number;
}

const UPSERT_BATCH = 100;

export async function ingestPdfBuffer(filename: string, buffer: Buffer): Promise<IngestResult> {
  await ensureCollection();
  const documentId = randomUUID();

  logger.info('ingest.extract.start', { filename });
  const pages = await extractPdf(buffer);
  logger.info('ingest.extract.done', { pages: pages.length });

  const chunks = await chunkPages(documentId, pages);
  const tableCount = chunks.filter((c) => c.type === 'table').length;
  logger.info('ingest.chunk.done', { total: chunks.length, tables: tableCount });

  if (chunks.length === 0) {
    return { documentId, filename, pages: pages.length, chunks: 0, tables: 0 };
  }

  const vectors = await embedTexts(chunks.map((c) => c.text));
  logger.info('ingest.embed.done', { vectors: vectors.length });

  const points = chunks.map((c, i) => ({
    id: crypto.randomUUID(),
    vector: vectors[i],
    payload: {
      documentId,
      filename,
      type: c.type,
      page: c.page,
      text: c.text,
      markdown: c.type === 'table' ? c.markdown : undefined,
      contextPrefix: c.type === 'table' ? c.contextPrefix : undefined,
      chunkIndex: c.type === 'narrative' ? c.chunkIndex : undefined,
      tableIndex: c.type === 'table' ? c.tableIndex : undefined,
    },
  }));

  for (let i = 0; i < points.length; i += UPSERT_BATCH) {
    const slice = points.slice(i, i + UPSERT_BATCH);
    await qdrant.upsert(env.QDRANT_COLLECTION, { points: slice });
    logger.info('ingest.upsert.batch', { i, n: slice.length });
  }

  return { documentId, filename, pages: pages.length, chunks: chunks.length, tables: tableCount };
}
