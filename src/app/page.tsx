'use client';
import { useState } from 'react';
import { Chat } from '@/components/Chat';
import { IngestPanel } from '@/components/IngestPanel';

export default function Page() {
  const [documentId, setDocumentId] = useState<string | undefined>();
  return (
    <main>
      <header>
        <h1>Local RAG</h1>
        <IngestPanel onIngested={setDocumentId} />
      </header>
      <Chat documentId={documentId} />
    </main>
  );
}
