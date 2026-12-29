// node --test account/links.test.mjs (Node 22.18+)
import assert from 'node:assert/strict';
import test from 'node:test';
import { accountHref, safeReturn } from './links.ts';

globalThis.location = new URL('https://180.184.177.162/zh/');

test('preserve section and deep links for both localizations', () => {
  for (const next of [
    '/', '/zh/', '/zh/company/', '/nuclear-fusion-energy/', '/phyntom-x8/',
    '/novels/', '/zh/novels/#book=abc&chapter=2', '/novels/#view=creator', '/shorts/', '/shorts/#show=fog-harbor', '/zh/shorts/#show=moon-letter',
    '/zh/fann-gaming-ai/#play/metal-max',
    '/console/#/business/c/acme/chat?tab=3', '/console/?lang=zh#/solo/', '/console/#/dev/',
  ]) {
    assert.equal(safeReturn(next), next);
    for (const lang of ['zh', 'en']) {
      const url = new URL(accountHref(lang, 'register', next), location);
      assert.equal(url.pathname, lang === 'zh' ? '/zh/account/' : '/account/');
      assert.equal(url.searchParams.get('next'), next);
    }
  }
});

test('reject offsite addresses, login loops, API paths and invalid destinations', () => {
  for (const target of [
    null, '/store-test/zh/fann-gaming-ai/#play/metal-max', 'https://elsewhere.example', '//outside.example', '/\\outside.example',
    '/%2Foutside.example', '/account/', '/zh/account/?view=login', '/v1/me', '/console/#/login',
    '/console/#//outside.example', '/unknown', '/zh/\n', '/aaa/../v1/me', '/%5c%5cno',
  ]) assert.equal(safeReturn(target), '');
});

test('tabs broadcast only that the current session changed', async () => {
  const { signalSession, watchSession, SESSION_KEY } = await import('./links.ts');
  const events = new EventTarget();
  globalThis.window = events;
  let count = 0;
  globalThis.localStorage = { setItem(key, value) {
    assert.equal(key, SESSION_KEY);
    assert.match(value, /^[0-9]+$/);
    events.dispatchEvent(Object.assign(new Event('storage'), {key}));
  }};
  const stop = watchSession(() => count++);
  signalSession();
  events.dispatchEvent(Object.assign(new Event('storage'), {key:'other'}));
  events.dispatchEvent(Object.assign(new Event('pageshow'), {persisted:true}));
  stop();
  signalSession();
  assert.equal(count, 2);
});
