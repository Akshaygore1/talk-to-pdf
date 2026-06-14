import { qdrant } from '../qdrant';
import { env } from '../env';
import { embedQuery } from '../embeddings';
import type { RetrievedChunk } from './types';

export async function retrieve(query: string, documentId?: string): Promise<RetrievedChunk[]> {
  const vector = await embedQuery(query);
  const filter = documentId
    ? { must: [{ key: 'documentId', match: { value: documentId } }] }
    : undefined;

  const result = await qdrant.search(env.QDRANT_COLLECTION, {
    vector,
    limit: env.TOP_K,
    filter,
    with_payload: true,
    score_threshold: 0.2,
  });

  return result.map((r) => ({
    id: String(r.id),
    score: r.score,
    type: (r.payload?.type as 'narrative' | 'table') ?? 'narrative',
    page: (r.payload?.page as number) ?? 0,
    text: (r.payload?.text as string) ?? '',
    markdown: r.payload?.markdown as string | undefined,
    filename: r.payload?.filename as string | undefined,
    documentId: (r.payload?.documentId as string) ?? '',
  }));
}
