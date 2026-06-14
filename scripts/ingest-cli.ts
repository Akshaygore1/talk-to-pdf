import { readFileSync } from 'fs';
import { resolve } from 'path';
import { ingestPdfBuffer } from '../src/lib/rag/ingest';

const path = process.argv[2];
if (!path) {
  console.error('Usage: npm run ingest -- ./path/to/file.pdf');
  process.exit(1);
}
const buf = readFileSync(resolve(path));
const filename = path.split('/').pop() ?? 'document.pdf';

ingestPdfBuffer(filename, buf)
  .then((r) => {
    console.log(JSON.stringify(r, null, 2));
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
