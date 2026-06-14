import OpenAI from 'openai';
import { env } from './env';
import { logger } from './logger';

const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

async function embedBatch(inputs: string[]): Promise<number[][]> {
  const response = await openai.embeddings.create({
    model: env.EMBEDDING_MODEL,
    input: inputs,
    dimensions: env.EMBEDDING_DIM,
    encoding_format: 'float',
  });

  const embeddings = response.data.map((item) => item.embedding);
  if (embeddings.length !== inputs.length) {
    throw new Error(`OpenAI returned ${embeddings.length} embeddings for ${inputs.length} inputs`);
  }

  embeddings.forEach((embedding, index) => {
    if (embedding.length !== env.EMBEDDING_DIM) {
      throw new Error(`OpenAI embedding ${index} has ${embedding.length} dimensions; expected ${env.EMBEDDING_DIM}`);
    }
  });

  return embeddings;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += env.EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(i, i + env.EMBEDDING_BATCH_SIZE);
    const t0 = Date.now();
    out.push(...(await embedBatch(batch)));
    logger.info('embeddings.batch', {
      model: env.EMBEDDING_MODEL,
      dim: env.EMBEDDING_DIM,
      i,
      n: batch.length,
      ms: Date.now() - t0,
      remaining: texts.length - i - batch.length,
    });
  }
  return out;
}

export async function embedQuery(text: string): Promise<number[]> {
  const [embedding] = await embedBatch([text]);
  return embedding;
}
