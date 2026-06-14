'use client';
import { useState } from 'react';

export function IngestPanel({ onIngested }: { onIngested: (documentId: string) => void }) {
  const [status, setStatus] = useState<'idle' | 'uploading' | 'done' | 'error'>('idle');
  const [info, setInfo] = useState<string>('');

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setStatus('uploading');
    setInfo(`Uploading ${f.name} (${(f.size / 1e6).toFixed(1)} MB)…`);
    const form = new FormData();
    form.append('file', f);
    try {
      const res = await fetch('/api/ingest', { method: 'POST', body: form });
      if (!res.ok) throw new Error((await res.json()).error ?? 'Ingest failed');
      const json = await res.json();
      setInfo(`${json.filename} — ${json.pages} pages, ${json.chunks} chunks (${json.tables} tables)`);
      setStatus('done');
      onIngested(json.documentId);
    } catch (err) {
      setInfo((err as Error).message);
      setStatus('error');
    }
  }

  return (
    <div className="ingest">
      <label>
        <span>Ingest PDF</span>
        <input type="file" accept="application/pdf" onChange={onFile} disabled={status === 'uploading'} />
      </label>
      {info && <p className={`status ${status}`}>{info}</p>}
    </div>
  );
}
