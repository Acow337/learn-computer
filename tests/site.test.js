/* 不开浏览器也能查的事：链接断没断，脚本要找的元素在不在，黄色改没改漏 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const list = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => !f.startsWith('.')).sort().map((f) => `${dir}/${f}`);
const pages = ['index.html', ...list('chapters')];
const code = [...list('js/core'), ...list('js/ui'), ...list('js/pages')];

test('目录、章节文件和“下一章”对得上', () => {
  const names = [...read('js/ui/ui.js').matchAll(/file: '([^']+)', name: '([^']+)'/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(names.map(([f]) => `chapters/${f}`), list('chapters'));
  names.forEach(([file, name], i) => {
    const html = read(`chapters/${file}`);
    assert.match(html, new RegExp(`data-chapter="${i + 1}"`));
    assert.match(html, new RegExp(`<h1 class="sr">第 ${i + 1} 章：${name}</h1>`));
    const next = /<nav class="next"[\s\S]*?<a href="([^"]+)">([^<]+)</.exec(html);
    if (names[i + 1]) assert.deepEqual([next[1], next[2]], names[i + 1]);
    else assert.equal(next[1], '../index.html');
  });
});

test('页面里引用的文件都在', () => {
  for (const page of pages) {
    for (const [, url] of read(page).matchAll(/(?:href|src)="([^"#]+)"/g)) {
      if (/^https:/.test(url)) continue;
      assert.ok(fs.existsSync(path.join(ROOT, path.dirname(page), url)), `${page} → ${url}`);
    }
  }
});

test('脚本不从外面下载任何东西', () => {
  for (const page of pages) assert.doesNotMatch(read(page), /<(?:script|link|img|iframe)[^>]+(?:src|href)="(?:https?:)?\/\//);
  for (const f of code) assert.doesNotMatch(read(f), /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|importScripts/, f);
});

test('脚本要找的元素，页面里都有，编号也不重复', () => {
  for (const page of pages) {
    const ids = [...read(page).matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${page} 有重复的 id`);
    const script = `js/pages/${path.basename(page, '.html')}.js`;
    for (const [, id] of read(script).matchAll(/\$\('#([\w-]+)/g)) assert.ok(ids.includes(id), `${script} 要找 #${id}`);
  }
});

test('黄色只写在该写的三个地方，而且是同一个颜色', () => {
  const yellow = /--on: (#[\da-f]{6});/i.exec(read('css/site.css'))[1];
  const everywhere = new RegExp(yellow, 'gi');
  assert.equal(read('css/site.css').match(everywhere).length, 1);
  assert.match(read('favicon.svg'), everywhere);
  const [, rgb] = /const YELLOW = \[([\d, ]+)\]/.exec(read('js/pages/10-pixel.js'));
  const hex = rgb.split(',').map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  assert.equal(`#${hex}`, yellow.toLowerCase());
  for (const f of [...pages, ...code]) assert.doesNotMatch(read(f), new RegExp(yellow, 'i'), f);
});

test('结果区先藏着，量完才露面：样式表盖不住 hidden', () => {
  assert.match(read('css/site.css'), /\[hidden\]\s*{\s*display:\s*none\s*!important/);
  for (const page of pages) {
    const script = read(`js/pages/${path.basename(page, '.html')}.js`);
    for (const [, id] of read(page).matchAll(/id="([\w-]+)" hidden/g)) {
      assert.match(script, new RegExp(`\\$\\('#${id}'\\)\\.hidden = `), `${page} 的 #${id} 没有人把它露出来`);
    }
  }
});
