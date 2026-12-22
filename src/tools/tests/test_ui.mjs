// Node 24. Exercise the actual updater controller and the client/web token hooks.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const ui = read('frontend/index.tsx');
const code = stripTypeScriptTypes(ui.slice(ui.indexOf('declare const backend'), ui.indexOf('const Updates =')));
const version = read('frontend/build_info.ts').match(/VERSION = "([\d.]+)"/)[1];
const wait = () => new Promise(resolve => setImmediate(resolve));
async function fixture(platform, state, late = false) {
  const timers = [], checks = [], writes = [];
  const backend = {
    be_state: async () => 'version=' + version + ';' + state,
    be_set_auto: async enabled => { writes.push(enabled); return 'OK'; },
    be_update: async (manual, channel) => { checks.push([manual, channel]); return 'INFO 0.8.12'; },
  };
  const ctx = vm.createContext({
    navigator: {platform}, VERSION: version, TEST_CHANNEL: false,
    backend: late ? undefined : backend,
    localStorage: {getItem: () => null, setItem: (...a) => writes.push(a)},
    setTimeout: (fn, ms) => timers.push({fn, ms}), setInterval: (fn, ms) => timers.push({fn, ms}),
  });
  vm.runInContext(code + '\nstartUpdater()', ctx);
  await wait();
  if (late) {
    ctx.backend = backend;
    const retry = timers.shift();
    assert.equal(retry.ms, 15000);
    await retry.fn();
  }
  return {ctx, timers, checks, writes};
}
for (const platform of ['Linux x86_64', 'Win32']) {
  // Even a misleading browser platform must respect manual-only mode from Lua.
  const {ctx, timers, checks, writes} = await fixture(platform, 'manual=1;nosupport=1;auto=0');
  assert.equal(timers.length, 0);
  assert.deepEqual(checks, []);
  assert.match(ctx.idleStatus({}), /Файлы на дыску не змяняюцца/);
  await ctx.checkUpdate(false);
  assert.deepEqual(checks, []);
  ctx.setAuto(true);
  await ctx.checkUpdate(true);
  assert.deepEqual(checks, [[true, 'stable']]);
  assert.deepEqual(writes, []);
  assert.match(ctx.describe('INFO 0.8.12'), /Подпіс не правераны/);
}
for (const enabled of [false, true]) {
  const {timers, checks} = await fixture('Win32', 'auto=' + Number(enabled), enabled);
  assert.deepEqual(timers.map(t => t.ms), [120000, 900000]);
  timers[0].fn();
  await wait();
  assert.deepEqual(checks, enabled ? [[false, 'stable']] : []);
}

const forms = ['Free', 'Бесплатно', 'Безкоштовно', 'Za darmo'];
const be = 'Бясплатна';
const rules = JSON.parse(read('webview/scoped.json'));
assert.ok(rules.store.some(([, , sources, target]) =>
  target === be && forms.every(f => sources.includes(f))));
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; ++i) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return (h % 2176782336).toString(36);
}
const hashes = forms.map(hash);
const pack = JSON.stringify({Sample: [[be, hashes.join(' ')]]});
const tokens = read('inject/tokens.js').replace('@@PACK@@', pack).replace('@@PACK2@@', pack);
const client = vm.createContext({window: {}});
vm.runInContext(tokens, client);
const web = read('webview/preload.ts');
assert.ok(!web.includes("r.slice(0, 60)") && !web.includes("url: location.href"));
const hook = web.slice(web.indexOf('function mainWorld('), web.indexOf('// --- 2. Замена тэксту'));
const browser = vm.createContext({
  window: {}, performance, location: {hostname: 'store.steampowered.com', pathname: '/'},
  pack: {Sample: [[be, ...hashes]], language: [['russian', ...['english','russian','ukrainian','polish'].map(hash)]]},
});
vm.runInContext(stripTypeScriptTypes(hook + '\n}\nmainWorld(pack, {}, {}, {}, {}, {});'), browser);
for (const src of [...forms, be, 'A changed string']) {
  const want = forms.includes(src) ? be : src;
  const input = {Sample: src, GameTitle: src};
  const output = client.window.__beTranslateClientTokens(input);
  assert.equal(input.Sample, src);
  assert.equal(output.Sample, want);
  assert.equal(output.GameTitle, src);
  for (const ctx of [client, browser]) {
    ctx.src = src;
    assert.equal(vm.runInContext("new Map([['#Sample',src]]).get('#Sample')", ctx), want);
    assert.equal(vm.runInContext("new Map([['#UserText',src]]).get('#UserText')", ctx), src);
  }
}
for (const name of ['language', '#language']) {
  for (const locale of ['english', 'russian', 'ukrainian', 'polish']) {
    browser.name = name;
    browser.locale = locale;
    assert.equal(vm.runInContext("new Map([[name,locale]]).get(name)", browser), locale);
  }
}
// The client may load the same key several times. The package size only counts distinct keys.
const diagnostics = vm.runInNewContext(code + '\nclientDiagnostics', {});
const stats = client.window.__beStats;
const result = diagnostics(stats);
assert.equal(result.replacements, '4');
assert.equal(result.dictionarySize, '1');
assert.deepEqual([...result.keys], ['Sample']);
assert.equal(diagnostics({applied: 0, total: 0}).replacements, '0');
assert.equal(diagnostics({skipped: []}).summary, 'няма');
assert.equal(diagnostics({}).summary, 'няма звестак');
const longKey = 'SteamFrame_TestResult_' + 'LongKey'.repeat(30);
const skipped = Object.freeze([longKey, 'Other', longKey]);
assert.deepEqual([...diagnostics({skipped}).keys], [longKey, 'Other']);
assert.equal(diagnostics({skipped}).summary, 'Унікальных ключоў: 2');
assert.match(diagnostics({skipped: Array(500).fill('Repeat')}).summary, /500 пропускаў: 1$/);
assert.equal(stats.applied, forms.length);
assert.deepEqual([...stats.skipped], ['Sample']);
console.log('Client replacement counts, dictionary size and skipped key list OK');
// The date moved between the two headings in some locales during voting.
const awards = '.seasonal_sale .home_seasonal_banner.steamawards[style*="steamawards2026/"] .home_seasonal_banner_';
const labels = [
  ['eyebrow', 'Выберыце пераможцаў'],
  ['title', 'Прэмія Steam 2026'],
  ['button', 'Галасаваць'],
];
const banners = [
  ['en', 'Cast your votes in the 2026', 'Steam Awards', 'Vote now'],
  ['ru', 'Проголосуйте на', 'премии Steam 2026 года', 'Голосовать'],
  ['uk', 'Проголосуйте на', 'нагородах Steam', 'Голосувати'],
  ['pl', 'Oddaj swoje głosy na', 'Nagrody Steam 2026', 'Głosuj teraz'],
  ['ru', 'Проголосуйте на 2026', 'премии Steam', 'Голосуйте'],
  ['uk', 'Проголосуйте на нагородах Steam', 'Нагороди Steam', 'Голосувати'],
  ['pl', 'Oddaj swoje głosy na 2026', 'Nagrody Steam', 'Głosuj teraz'],
];
const scopedHook = web.slice(web.indexOf('function mainWorld('), web.indexOf("// 2c'."));
const scopedCode = stripTypeScriptTypes(scopedHook + '\nwindow.translate = scopedText; }\nmainWorld({}, {}, {}, {}, rules, {});');
for (const [lang, ...texts] of banners) {
  const page = vm.createContext({
    window: {}, rules, performance, URL, URLSearchParams, location: new URL('https://store.steampowered.com/'),
    document: {documentElement: {lang}, cookie: '', createElement: () => ({}), head: {appendChild() {}}},
  });
  vm.runInContext(scopedCode, page);
  for (const [i, [field, target]] of labels.entries()) {
    const element = {matches: sel => sel === awards + field};
    assert.equal(page.window.translate(element, texts[i]), target, lang + ': ' + field);
    assert.equal(page.window.translate({matches: () => false}, texts[i]), null);
    assert.equal(page.window.translate(element, texts[i] + ' 2027'), null);
  }
}
for (const lang of ['en', 'ru', 'uk', 'pl']) {
  const location = new URL('https://help.steampowered.com/' + lang + '/wizard/HelpWithGame');
  const path = '/wizard/HelpWithGameIssue';
  const action = 'a.help_wizard_button[href*="' + path + '"][href$="issueid=123"]';
  const page = vm.createContext({
    window: {}, rules: {'support-game-details': [[action, 'text', ['%1$s'], 'Action']]},
    performance, URL, URLSearchParams, location,
    document: {baseURI: location.href, documentElement: {lang}, cookie: ''},
  });
  vm.runInContext(scopedCode, page);
  const button = (href, textContent = 'New label') => page.window.translate({
    matches: s => s === action, closest: () => ({getAttribute: () => href, textContent}),
  }, 'New label');
  const valid = '/' + lang + path + '/?appid=42&issueid=123';
  assert.equal(button(valid), 'Action');
  assert.equal(button(valid, 'New label Help'), null);
  for (const href of ['https://example.invalid' + valid, '/unknown' + path + '?issueid=123', valid.replace('issueid', 'otherissueid'),
    valid.replace(path, path + 'Other'), valid.replace('appid', 'issueid'), valid + '4']) {
    assert.equal(button(href), null, href);
  }
}
// Reuse a single page, as Steam does for navigation without a full reload.
const routeCode = stripTypeScriptTypes(web.slice(web.indexOf('function mainWorld('),
  web.indexOf('const lateObserver =')) +
  '\nObject.assign(window, {scopedText, refreshSupportRules, lateContainers}); }\nmainWorld({}, {}, {}, {}, rules, {});');
for (const [lang, text] of [
  ['en', 'You completed 17 achievement sets'],
  ['ru', 'Вы завершили наборы достижений: 17'],
  ['uk', 'Ви завершили набори досягнень: 17'],
  ['pl', 'Ukończone zestawy osiągnięć: 17'],
]) {
  const location = new URL('https://store.steampowered.com/');
  const page = vm.createContext({
    window: {}, rules, performance, URL, URLSearchParams, location,
    localStorage: {getItem: () => JSON.stringify({ts: Date.now(), list: []})},
    document: {documentElement: {lang}, cookie: '', createElement: () => ({remove() {}}), head: {appendChild() {}}},
  });
  vm.runInContext(routeCode, page);
  const w = page.window;
  const heading = {textContent: text, matches: sel => sel.includes('h2'), closest: () => null};
  const change = path => {
    location.pathname = path;
    assert.ok(w.refreshSupportRules());
    assert.equal(w.refreshSupportRules(), false);
  };
  assert.match(w.lateContainers(), /home_seasonal_banner/);
  change('/search/');
  assert.equal(w.lateContainers(), '#termsnone');
  change('/replay/my/2026');
  assert.equal(w.lateContainers(), '');
  assert.equal(w.scopedText(heading, text), 'Поўных набораў дасягненняў — 17');
  assert.equal(w.scopedText({...heading, closest: () => ({})}, text), null);
  change('/');
  assert.equal(w.scopedText(heading, text), null);
}
console.log('UI schedule, settings, EN/RU/UK/PL token hooks, locale, action guards, navigation, Replay and Steam Awards OK');
