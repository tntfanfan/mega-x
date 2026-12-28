import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import ts from 'typescript';
const root = path.resolve(import.meta.dirname, '..');
const read = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const source = fs.readFileSync(path.join(root, 'i18n/runtime.ts'), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions: {esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
function runtime(href, stored = {}, blocked = false) {
  const document = {documentElement: {}};
  const storage = new Map(Object.entries(stored));
  const sandbox = {exports: {}, URL, URLSearchParams, location: new URL(href), document,
    navigator: {languages: ['zh-CN', 'en']},
    localStorage: {getItem(key) {if (blocked) throw Error('blocked'); return storage.get(key) || null;}, setItem(key, value) {if (blocked) throw Error('blocked'); storage.set(key, value);}},
    require(name) {return read('i18n/' + name.replace('./', ''));}};
  vm.runInNewContext(compiled, sandbox);
  return {...sandbox.exports, document, storage};
}
test('public URLs determine language; console honors an explicit choice and storage', () => {
  assert.equal(runtime('https://mega.test/').locale, 'en');
  assert.equal(runtime('https://mega.test/ar/novels/').locale, 'ar');
  assert.equal(runtime('https://mega.test/zh/account/').locale, 'zh');
  assert.equal(runtime('https://mega.test/console/?lang=ar#/business/', {'phyntom.locale': 'zh'}).locale, 'ar');
  assert.equal(runtime('https://mega.test/console/', {'phyntom.locale': 'en'}).locale, 'en');
  assert.equal(runtime('https://mega.test/console/?lang=invalid', {}, true).locale, 'zh');
  assert.equal(runtime('https://mega.test/ar/novels/').document.documentElement.dir, 'rtl');
  assert.equal(runtime('https://mega.test/zh/novels/').document.documentElement.dir, 'ltr');
});
test('switching preserves a reader chapter, return URL, and console company route', () => {
  const r = runtime('https://mega.test/ar/novels/');
  assert.equal(r.localizedHref('/zh/novels/?q=one#book=abc&chapter=4'), '/ar/novels/?q=one#book=abc&chapter=4');
  assert.equal(r.localizedHref('/console/?lang=zh#/business/c/x/chat?dept=dept-game'), '/console/?lang=ar#/business/c/x/chat?dept=dept-game');
  assert.equal(r.localizedHref('/ar/account/?view=login&next=%2Fconsole%2F', 'en'), '/account/?view=login&next=%2Fconsole%2F');
  assert.equal(r.localizedHref('https://other.test/'), 'https://other.test/');
  assert.equal(r.localizedHref('//other.test/'), '//other.test/');
});
test('interpolated user content is never translated or recursively interpolated', () => {
  const r = runtime('https://mega.test/ar/');
  assert.equal(r.ui('{{v0}}', {v0: '世界设定 {{v1}}'}), '世界设定 {{v1}}');
  assert.equal(r.ui('{{v0}}', {v0: 0}), '0');
});
const tokens = value => [...value.matchAll(/\{\{[^}]+\}\}/g)].map(m => m[0]).sort();
for (const folder of ['i18n', 'console/src/i18n']) test(`${folder}: all three catalogs have matching keys and placeholders`, () => {
  const en = read(folder + '/en.json');
  const keys = Object.keys(en).filter(k => !k.startsWith('_')).sort();
  for (const lang of ['zh', 'ar']) {
    const data = read(folder + '/' + lang + '.json');
    assert.deepEqual(Object.keys(data).filter(k => !k.startsWith('_')).sort(), keys);
    for (const key of keys) {
      assert.equal(typeof data[key], 'string', key);
      assert.ok(data[key].trim(), key);
      assert.deepEqual(tokens(data[key]), tokens(en[key]), key);
      assert.doesNotMatch(data[key], /ZXQ|«MISSING:/, key);
    }
  }
});
test('authored UI catalogs preserve every interpolation and have no draft markers', () => {
  const en = read('i18n/ui.en.json'), ar = read('i18n/ui.ar.json');
  assert.ok(Object.keys(en).length > 1000);
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en)) for (const data of [en, ar]) {
    assert.ok(data[key].trim(), key);
    assert.deepEqual(tokens(data[key]), tokens(key), key);
    assert.doesNotMatch(data[key], /ZXQ|«MISSING:/, key);
  }
});


test('authored UI calls include translations even in error and confirmation branches', () => {
  const en = read('i18n/ui.en.json'), ar = read('i18n/ui.ar.json');
  const missing = [];
  function visitDirectory(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!['node_modules', 'dist'].includes(entry.name)) visitDirectory(file); continue; }
      if (!/\.[tj]sx?$/.test(file) || /\.test\./.test(file)) continue;
      const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
      function visit(node) {
        if (ts.isCallExpression(node) && node.expression.getText(ast) === '__ui' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
          const key = node.arguments[0].text;
          if (/[\u3400-\u9fff]/.test(key) && (!(key in en) || !(key in ar))) missing.push(`${path.relative(root, file)}: ${key}`);
        }
        ts.forEachChild(node, visit);
      }
      visit(ast);
    }
  }
  for (const folder of ['console/src', 'account', 'shorts', 'novels']) visitDirectory(path.join(root, folder));
  assert.deepEqual(missing, []);
});
