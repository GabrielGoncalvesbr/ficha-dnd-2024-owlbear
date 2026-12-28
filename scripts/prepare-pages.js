import { cp, readFile, writeFile } from 'node:fs/promises';

await cp('dist', 'docs', { recursive: true });
await writeFile('docs/.nojekyll', '');
const manifest = JSON.parse(await readFile('docs/manifest.json', 'utf8'));
const site = 'https://gabrielgoncalvesbr.github.io/ficha-dnd-2024-owlbear/';
manifest.icon = new URL('icon.svg', site).href;
manifest.background_url = new URL('background.html', site).href;
manifest.action.icon = manifest.icon;
manifest.action.popover = new URL('index.html', site).href;
await writeFile('docs/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
const iconName = 'icon-d20-v' + manifest.version + '.svg';
await cp('docs/icon.svg', 'docs/' + iconName);
manifest.icon = new URL(iconName, site).href;
manifest.action.icon = manifest.icon;
const versionedManifest = 'manifest-v' + manifest.version + '.json';
await writeFile('docs/' + versionedManifest, JSON.stringify(manifest, null, 2) + '\n');
