'use client';
import { useChat } from 'ai/react';
import { useEffect, useMemo, useRef } from 'react';
import { SourcesPanel, type SourceItem } from './SourcesPanel';

export interface ChatProps {
  documentId?: string;
}

export function Chat({ documentId }: ChatProps) {
  const { messages, input, handleInputChange, handleSubmit, isLoading, data, setInput } =
    useChat({
      api: '/api/chat',
      body: { documentId },
      streamProtocol: 'data',
    });

  const sources: SourceItem[] = useMemo(() => {
    if (!data) return [];
    const packets = (data as Array<{ value?: { kind?: string; payload?: SourceItem[] } }>).filter(
      (d) => d?.value?.kind === 'sources'
    );
    if (packets.length === 0) return [];
    return packets[packets.length - 1].value!.payload!;
  }, [data]);

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="chat-grid">
      <section className="chat-main">
        <div ref={scrollRef} className="messages">
          {messages.length === 0 && (
            <div className="empty">
              <p>Ask a question about the ingested document.</p>
              <div className="suggestions">
                {[
                  'Summarize the income statement.',
                  'What was Q3 revenue?',
                  'List the risk factors.',
                ].map((s) => (
                  <button key={s} onClick={() => setInput(s)} type="button">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`bubble ${m.role}`}>
              <div className="role">{m.role}</div>
              <div className="content">{m.content}</div>
            </div>
          ))}
          {isLoading && messages[messages.length - 1]?.role === 'user' && (
            <div className="bubble assistant">
              <div className="role">assistant</div>
              <div className="content">…</div>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="composer">
          <input
            value={input}
            onChange={handleInputChange}
            placeholder="Ask a question…"
            autoFocus
          />
          <button type="submit" disabled={isLoading || !input.trim()}>
            Send
          </button>
        </form>
      </section>

      <SourcesPanel sources={sources} />
    </div>
  );
}
