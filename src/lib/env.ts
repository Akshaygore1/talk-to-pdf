import { z } from 'zod';

function firstNonEmpty(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => value?.trim());
}

function normalizeCommandCodeModel(model: string): string {
  return model.startsWith('deepseek-') ? `deepseek/${model}` : model;
}

const schema = z.object({
  CMD_API_KEY: z.string().optional(),
  COMMANDCODE_API_KEY: z.string().optional(),
  DEEPSEEK_API_KEY: z.string().optional(),

  CMD_BASE_URL: z.string().url().optional(),
  COMMANDCODE_BASE_URL: z.string().url().optional(),
  DEEPSEEK_BASE_URL: z.string().url().optional(),

  CMD_MODEL: z.string().optional(),
  COMMANDCODE_MODEL: z.string().optional(),
  DEEPSEEK_MODEL: z.string().optional(),

  OPENAI_API_KEY: z.string().min(1, 'OPENAI_API_KEY is required for embeddings'),

  QDRANT_URL: z.string().url().default('http://localhost:6333'),
  QDRANT_COLLECTION: z.string().default('documents_openai_embedding_3_small'),

  EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EMBEDDING_BATCH_SIZE: z.coerce.number().int().positive().max(2048).default(32),
  EMBEDDING_DIM: z.coerce.number().int().min(128).max(3072).default(1536),

  CHUNK_SIZE: z.coerce.number().int().positive().default(800),
  CHUNK_OVERLAP: z.coerce.number().int().nonnegative().default(150),
  TOP_K: z.coerce.number().int().positive().default(8),

  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
}).transform((value, ctx) => {
  const commandCodeApiKey = firstNonEmpty(
    value.CMD_API_KEY,
    value.COMMANDCODE_API_KEY,
    value.DEEPSEEK_API_KEY,
  );

  if (!commandCodeApiKey) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CMD_API_KEY'],
      message: 'CMD_API_KEY is required for CommandCode chat',
    });
  }

  return {
    ...value,
    CMD_API_KEY: commandCodeApiKey ?? '',
    CMD_BASE_URL:
      firstNonEmpty(value.CMD_BASE_URL, value.COMMANDCODE_BASE_URL, value.DEEPSEEK_BASE_URL) ??
      'https://api.commandcode.ai/provider/v1',
    CMD_MODEL: normalizeCommandCodeModel(
      firstNonEmpty(value.CMD_MODEL, value.COMMANDCODE_MODEL, value.DEEPSEEK_MODEL) ??
        'deepseek/deepseek-v4-pro',
    ),
  };
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}
export const env = parsed.data;
