// Copies the site and adds ?v=<version> to every local script and style reference,
// so a browser never mixes cached files from an older release with new ones.
// Usage: node version-files.mjs <source> <target> <version>
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const [source, target, version] = process.argv.slice(2);
if (!source || !target || !/^[\w.-]+$/.test(version ?? '')) throw new Error('Usage: version-files.mjs <source> <target> <version>');
cpSync(source, target, { recursive: true });

const files = readdirSync(target, { recursive: true }).map(f => join(target, f)).filter(f => statSync(f).isFile());
const used = new Set();
const isLocal = ref => !/^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(ref);

function stamp(text, pattern, file) {
  return text.replace(pattern, (all, before, ref, after) => {
    if (!isLocal(ref)) return all;
    const path = resolve(dirname(file), ref);
    if (!existsSync(path)) throw new Error(`${relative(target, file)} points to a missing file: ${ref}`);
    used.add(path);
    return `${before}${ref}?v=${version}${after}`;
  });
}
const IMPORT = /(^[ \t]*(?:import|export)\b[^'"`;]*?|[;}][ \t]*import\b[^'"`;]*?)(['"])(\.{1,2}\/[^'"?]+\.m?js)\2/gm;
const imports = (text, file) => text.replace(IMPORT, (all, before, quote, ref) =>
  before + stamp(quote + ref + quote, /(['"])([^'"]+)(['"])/, file));

for (const file of files) {
  if (!/\.(html|m?js|css)$/.test(file)) continue;
  let text = readFileSync(file, 'utf8');
  if (file.endsWith('.html')) text = imports(stamp(text, /(\b(?:src|href)=["'])([^"'?#]+\.(?:m?js|css))(["'])/g, file), file);
  else if (file.endsWith('.css')) text = stamp(text, /(@import\s+(?:url\()?["']?)([^"')?\s]+\.css)(["']?\)?)/g, file);
  else text = imports(text, file);
  writeFileSync(file, text);
}

// Every script and style has to be reachable through a versioned reference.
const missed = files.filter(f => /\.(m?js|css)$/.test(f) && !used.has(resolve(f)));
if (missed.length) throw new Error('Not versioned: ' + missed.map(f => relative(target, f)).join(', '));
console.log(`Versioned ${used.size} files as ${version}`);
