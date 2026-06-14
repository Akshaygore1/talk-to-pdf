'use client';
export interface SourceItem {
  id: string;
  score: number;
  type: 'narrative' | 'table';
  page: number;
  text: string;
  markdown?: string;
  filename?: string;
  documentId: string;
}

export function SourcesPanel({ sources }: { sources: SourceItem[] }) {
  return (
    <aside className="sources">
      <h2>Sources</h2>
      {sources.length === 0 ? (
        <p className="status">Sources will appear after your first question.</p>
      ) : (
        sources.map((s, i) => (
          <article key={s.id} className="source">
            <header>
              <span className={`badge ${s.type}`}>{s.type === 'table' ? 'TABLE' : 'TEXT'}</span>
              <span className="idx">[{i + 1}]</span>
              <span className="page">p.{s.page}</span>
              <span className="score">{s.score.toFixed(2)}</span>
            </header>
            <pre>{s.type === 'table' && s.markdown ? s.markdown : s.text}</pre>
          </article>
        ))
      )}
    </aside>
  );
}
