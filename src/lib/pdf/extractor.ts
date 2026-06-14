import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { detectTablesInPage, type PageSegment } from './table-detector';
import { cleanText } from './text-cleaner';

export interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  hasEOL: boolean;
}

export interface ExtractedPage {
  pageNumber: number;
  segments: PageSegment[];
}

export async function extractPdf(buffer: Buffer | Uint8Array): Promise<ExtractedPage[]> {
  const data = new Uint8Array(buffer);
  const doc = await pdfjs.getDocument({
    data,
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
  }).promise;

  const pages: ExtractedPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const items: TextItem[] = (tc.items as Array<Record<string, unknown>>)
      .filter((it) => 'str' in it)
      .map((it) => {
        const transform = it.transform as number[];
        return {
          str: it.str as string,
          x: transform[4],
          y: transform[5],
          width: (it.width as number) ?? 0,
          height: (it.height as number) ?? Math.abs(transform[3] || 10),
          fontName: (it.fontName as string) ?? '',
          hasEOL: (it.hasEOL as boolean) ?? false,
        };
      });
    const segments = detectTablesInPage(items);
    for (const s of segments) if (s.type === 'narrative') s.content = cleanText(s.content);
    pages.push({ pageNumber: i, segments });
  }
  return pages;
}
