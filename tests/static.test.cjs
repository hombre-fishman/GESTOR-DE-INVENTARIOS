const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pages = ['index.html', 'recuperar.html'];
test('Los scripts de JavaScript tienen sintaxis válida', () => {
  for (const file of fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'))) {
    new vm.Script(read('js/' + file), {filename: file});
  }
});
for (const file of pages) {
  test(file + ': scripts internos y recursos locales', () => {
    const html = read(file);
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!/\bsrc\s*=/.test(match[1])) new vm.Script(match[2], {filename: file});
    }
    for (const match of html.matchAll(/<(?:script|link|a)\b[^>]*?\b(?:src|href)="([^"]+)"/gi)) {
      const url = match[1];
      if (/^(?:[a-z]+:|\/\/|#)/i.test(url)) continue;
      assert.ok(fs.existsSync(path.resolve(root, url.split(/[?#]/)[0])), 'Recurso ausente: ' + url);
    }
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'IDs duplicados en ' + file);
  });
}
test('Los controles de los módulos existen en el HTML', () => {
  const html = read('index.html');
  for (const file of ['js/operaciones.js','js/usuarios.js']) {
    for (const match of read(file).matchAll(/\$\('([^']+)'\)/g)) {
      assert.ok(html.includes('id="' + match[1] + '"'), file + ': falta #' + match[1]);
    }
  }
  for (const id of ['form-producto','form-proveedor','form-cliente','form-venta','invite-form']) {
    assert.ok(html.includes('id="' + id + '"'), 'Formulario ausente: ' + id);
  }
});
test('El frontend apunta exclusivamente al proyecto autorizado', () => {
  const code = read('js/supabase.js');
  assert.match(code, /https:\/\/xxfgmsrsgnqlzwsbsjjv\.supabase\.co/);
  assert.match(code, /sb_publishable_/);
  assert.doesNotMatch(code, /sb_secret_/);
});
test('Docker copia solamente los recursos públicos', () => {
  const file = read('Dockerfile');
  assert.doesNotMatch(file, /COPY\s+\.\s/);
  assert.match(read('compose.yaml'), /127\.0\.0\.1:8000:80/);
  assert.match(read('compose.yaml'), /name: prostock/);
});
