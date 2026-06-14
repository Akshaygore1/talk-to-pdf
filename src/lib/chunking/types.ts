export type ChunkType = 'narrative' | 'table';

export interface BaseChunk {
  type: ChunkType;
  page: number;
  text: string;
  documentId: string;
  metadata: Record<string, unknown>;
}

export interface NarrativeChunk extends BaseChunk {
  type: 'narrative';
  chunkIndex: number;
}

export interface TableChunk extends BaseChunk {
  type: 'table';
  tableIndex: number;
  markdown: string;
  contextPrefix: string;
}

export type Chunk = NarrativeChunk | TableChunk;
