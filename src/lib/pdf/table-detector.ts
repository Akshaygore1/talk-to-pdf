import type { TextItem } from './extractor';

const MIN_TABLE_ROWS = 2;
const MIN_TABLE_COLS = 2;
const X_CLUSTER_GAP = 12;
const COLUMN_ASSIGN_TOL = 25;
const COL_MIN_FREQ = 0.2;

interface Row {
  y: number;
  cells: { x: number; text: string; endX: number }[];
  fullText: string;
}

export interface PageSegment {
  type: 'narrative' | 'table';
  content: string;
}

export function detectTablesInPage(items: TextItem[]): PageSegment[] {
  if (items.length === 0) return [];

  // (1) Group items into rows by y-coordinate (font-size-aware tolerance)
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Row[] = [];
  for (const it of sorted) {
    const text = it.str;
    if (!text || !text.trim()) continue;
    const last = rows[rows.length - 1];
    const tol = Math.max(2, it.height * 0.4);
    if (last && Math.abs(last.y - it.y) <= tol) {
      last.cells.push({ x: it.x, text, endX: it.x + it.width });
      last.fullText += (last.fullText && !last.fullText.endsWith(' ') ? ' ' : '') + text;
    } else {
      rows.push({
        y: it.y,
        cells: [{ x: it.x, text, endX: it.x + it.width }],
        fullText: text,
      });
    }
  }
  for (const r of rows) r.cells.sort((a, b) => a.x - b.x);

  // (2) Detect column anchors by clustering x-starts across all rows
  const xs = rows.flatMap((r) => r.cells.map((c) => c.x)).sort((a, b) => a - b);
  const anchors: number[] = [];
  if (xs.length > 0) {
    let cluster: number[] = [xs[0]];
    for (let i = 1; i < xs.length; i++) {
      if (xs[i] - cluster[cluster.length - 1] > X_CLUSTER_GAP) {
        if (cluster.length >= Math.max(2, Math.floor(rows.length * COL_MIN_FREQ))) {
          anchors.push(cluster[0]);
        }
        cluster = [xs[i]];
      } else {
        cluster.push(xs[i]);
      }
    }
    if (cluster.length >= Math.max(2, Math.floor(rows.length * COL_MIN_FREQ))) {
      anchors.push(cluster[0]);
    }
  }

  if (anchors.length < MIN_TABLE_COLS) {
    return [{ type: 'narrative', content: rows.map((r) => r.fullText).join('\n\n') }];
  }

  // (3) For each row, build its column mask
  const rowMask = rows.map((r) => {
    const mask = new Set<number>();
    for (const c of r.cells) {
      let best = -1,
        bestD = Infinity;
      for (let i = 0; i < anchors.length; i++) {
        const d = Math.abs(c.x - anchors[i]);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (bestD < COLUMN_ASSIGN_TOL) mask.add(best);
    }
    return mask;
  });

  // (4) Segment: consecutive tabular rows -> table; else narrative
  const segments: PageSegment[] = [];
  let buf: Row[] = [];
  let bufIsTable = false;

  const flush = () => {
    if (buf.length === 0) return;
    if (bufIsTable && buf.length >= MIN_TABLE_ROWS) {
      segments.push({ type: 'table', content: buildMarkdownTable(buf, anchors) });
    } else {
      segments.push({ type: 'narrative', content: buf.map((r) => r.fullText).join('\n\n') });
    }
    buf = [];
  };

  for (let i = 0; i < rows.length; i++) {
    const isTabular = rowMask[i].size >= MIN_TABLE_COLS;
    if (buf.length > 0 && isTabular !== bufIsTable) flush();
    bufIsTable = isTabular;
    buf.push(rows[i]);
  }
  flush();
  return segments;
}

function buildMarkdownTable(rows: Row[], anchors: number[]): string {
  const assign = (row: Row): string[] => {
    const out = anchors.map(() => '');
    for (const c of row.cells) {
      let best = -1,
        bestD = Infinity;
      for (let i = 0; i < anchors.length; i++) {
        const d = Math.abs(c.x - anchors[i]);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (bestD < COLUMN_ASSIGN_TOL) {
        out[best] = (out[best] ? out[best] + ' ' : '') + c.text.trim();
      }
    }
    return out;
  };
  const header = assign(rows[0]);
  const lines: string[] = [];
  lines.push('| ' + header.map((h) => h || ' ').join(' | ') + ' |');
  lines.push('| ' + header.map(() => '---').join(' | ') + ' |');
  for (let i = 1; i < rows.length; i++) {
    const cells = assign(rows[i]);
    lines.push('| ' + cells.map((c) => c || ' ').join(' | ') + ' |');
  }
  return lines.join('\n');
}
