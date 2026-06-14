export type RetrievedChunk = {
  id: string;
  score: number;
  type: 'narrative' | 'table';
  page: number;
  text: string;
  markdown?: string;
  filename?: string;
  documentId: string;
};
