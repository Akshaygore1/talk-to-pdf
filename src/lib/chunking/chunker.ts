import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { env } from '../env';
import type { ExtractedPage } from '../pdf/extractor';
import type { Chunk, NarrativeChunk, TableChunk } from './types';

const narrativeSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: env.CHUNK_SIZE,
  chunkOverlap: env.CHUNK_OVERLAP,
  separators: ['\n\n', '\n', '. ', '? ', '! ', ' ', ''],
});

export async function chunkPages(
  documentId: string,
  pages: ExtractedPage[]
): Promise<Chunk[]> {
  const chunks: Chunk[] = [];
  let nIdx = 0;
  let tIdx = 0;

  for (const page of pages) {
    let lastNarrative = '';
    for (const seg of page.segments) {
      if (seg.type === 'table') {
        const ctx = (lastNarrative || '').trim();
        const prefix = ctx.length > 200 ? ctx.slice(-200) : ctx;
        const header = prefix ? `Context: ${prefix}\n\n` : '';
        const body = `${header}Table on page ${page.pageNumber}:\n\n${seg.content}`;
        const chunk: TableChunk = {
          type: 'table',
          page: page.pageNumber,
          text: body,
          markdown: seg.content,
          contextPrefix: prefix,
          documentId,
          tableIndex: tIdx++,
          metadata: { source: 'pdf', page: page.pageNumber, kind: 'table' },
        };
        chunks.push(chunk);
      } else {
        if (seg.content.trim()) {
          const splits = await narrativeSplitter.splitText(seg.content);
          for (const s of splits) {
            const chunk: NarrativeChunk = {
              type: 'narrative',
              page: page.pageNumber,
              text: s,
              documentId,
              chunkIndex: nIdx++,
              metadata: { source: 'pdf', page: page.pageNumber, kind: 'narrative' },
            };
            chunks.push(chunk);
          }
          const tail = seg.content.trim();
          lastNarrative = tail.length > 200 ? tail.slice(-200) : tail;
        }
      }
    }
  }
  return chunks;
}
