// Actualiza o verifica las URLs de recursos según el contenido real del archivo.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const pages = ['index.html','recuperar.html'];
const refs = /(<(?:script|link)\b[^>]*?\b(?:src|href)=")((?:\.\/)?(?:js|css)\/[a-zA-Z0-9_./-]+\.(?:js|css))(?:\?v=[a-f0-9]+)?(")/gi;
const check = process.argv.includes('--check');
let stale = false;
for (const page of pages) {
  const filename = path.join(root, page);
  const original = fs.readFileSync(filename, 'utf8');
  const revised = original.replace(refs, (_, before, resource, after) => {
    const file = path.resolve(root, resource);
    if (!file.startsWith(root + path.sep)) throw new Error('Ruta no permitida: ' + resource);
    const bytes = fs.readFileSync(file);
    // Identificador Git del contenido: coincide con el blob SHA que devuelve GitHub.
    const version = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex').slice(0,12);
    return before + resource + '?v=' + version + after;
  });
  if (revised !== original) {
    stale = true;
    if (check) console.error(page + ': versiones desactualizadas. Ejecuta npm run version:assets.');
    else { fs.writeFileSync(filename, revised, 'utf8'); console.log('Actualizado: ' + page); }
  }
}
if (check && stale) process.exitCode = 1;
if (!stale) console.log('Versiones de recursos al día.');
