import { copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const output = join(root, 'build-vercel');
const react = join(root, 'UX', 'foreign-flow-lab', 'build');
const liveFiles = ['live.html', 'live.css', 'live.js', 'live-connection.js', 'style.css', 'interface.css'];

if (!statSync(join(react, 'index.html')).isFile()) throw new Error('Build React before packaging Vercel.');
if (existsSync(output)) {
  if (realpathSync(output) !== output) throw new Error('Vercel output must be a directory inside the repository.');
  rmSync(output, { recursive: true });
}
mkdirSync(output);
for (const file of liveFiles) copyFileSync(join(root, 'dist', file), join(output, file));
copyFileSync(join(react, 'index.html'), join(output, 'index.html'));

function copyBuild(source, target) {
  mkdirSync(target);
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const input = join(source, entry.name);
    const destination = join(target, entry.name);
    if (entry.isDirectory()) copyBuild(input, destination);
    else if (entry.isFile()) copyFileSync(input, destination);
    else throw new Error(`Unexpected entry in the React build: ${input}`);
  }
}

copyBuild(react, join(output, 'react'));
