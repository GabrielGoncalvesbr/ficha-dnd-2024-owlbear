import { cp, writeFile } from 'node:fs/promises';

await cp('dist', 'docs', { recursive: true });
await writeFile('docs/.nojekyll', '');
