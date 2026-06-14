import { ingestPdfBuffer } from '@/lib/rag/ingest';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return Response.json({ error: 'Missing "file" field' }, { status: 400 });
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      return Response.json({ error: 'Only PDF files are supported' }, { status: 415 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    logger.info('ingest.start', { filename: file.name, bytes: buf.length });
    const result = await ingestPdfBuffer(file.name, buf);
    logger.info('ingest.done', result);
    return Response.json(result);
  } catch (e) {
    logger.error('ingest.error', { message: (e as Error).message });
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
