import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from './env';
import { logger } from './logger';

export const qdrant = new QdrantClient({ url: env.QDRANT_URL });

let ensured = false;

function getDefaultVectorSize(collection: Awaited<ReturnType<typeof qdrant.getCollection>>): number | undefined {
  const vectors = collection.config.params.vectors;
  if (!vectors) return undefined;
  const size = (vectors as { size?: unknown }).size;
  return typeof size === 'number' ? size : undefined;
}

export async function ensureCollection(): Promise<void> {
  if (ensured) return;
  const existing = await qdrant.getCollections();
  if (!existing.collections.some((c) => c.name === env.QDRANT_COLLECTION)) {
    logger.info('qdrant.create', { name: env.QDRANT_COLLECTION, dim: env.EMBEDDING_DIM });
    await qdrant.createCollection(env.QDRANT_COLLECTION, {
      vectors: { size: env.EMBEDDING_DIM, distance: 'Cosine' },
    });
  } else {
    const collection = await qdrant.getCollection(env.QDRANT_COLLECTION);
    const size = getDefaultVectorSize(collection);
    if (size !== env.EMBEDDING_DIM) {
      throw new Error(
        `Qdrant collection "${env.QDRANT_COLLECTION}" has vector size ${size ?? 'unknown'}; expected ${env.EMBEDDING_DIM}. ` +
          'Use a new QDRANT_COLLECTION or recreate/re-ingest the collection for the current embedding model.',
      );
    }
  }
  ensured = true;
}
