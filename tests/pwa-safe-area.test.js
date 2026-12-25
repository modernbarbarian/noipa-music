const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function rule(selector) {
  const match = css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`));
  return match ? match[1] : '';
}

test('standalone viewport reserves the safe-area offset above the sticky topbar', () => {
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /apple-mobile-web-app-capable" content="yes"/);
  assert.match(css, /--safe-top:\s*env\(safe-area-inset-top,\s*0px\)/);
  assert.match(css, /--topbar-top:\s*calc\(var\(--safe-top\)\s*\+\s*8px\)/);

  const body = rule('body');
  assert.match(body, /padding-top:\s*var\(--topbar-top\)/);

  const topbar = rule('.topbar');
  assert.match(topbar, /position:\s*sticky/);
  assert.match(topbar, /top:\s*var\(--topbar-top\)/);
});

test('the status-bar strip above the topbar is covered against scrolling content', () => {
  const scrim = rule('body::before');
  assert.match(scrim, /position:\s*fixed/);
  assert.match(scrim, /top:\s*0/);
  assert.match(scrim, /height:\s*var\(--topbar-top\)/);
  assert.match(scrim, /background:\s*var\(--bg\)/);
  assert.match(scrim, /pointer-events:\s*none/);
});
