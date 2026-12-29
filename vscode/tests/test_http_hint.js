// Test für http-hint.js: nur ohne sicheren Kontext, Sprache aus der Option, sonst aus dem Browser.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'http-hint.js'), 'utf8');

function element() {
    return {
        style: {}, children: [], removed: false,
        setAttribute() {}, append(...c) { this.children.push(...c); }, remove() { this.removed = true; },
        addEventListener(type, fn) { this[type] = fn; },
    };
}

function run(isSecureContext, lang, language) {
    const body = element();
    vm.runInNewContext(code, {
        window: { isSecureContext }, navigator: { language },
        document: { currentScript: { dataset: { lang } }, body, createElement: element },
    });
    return body.children[0];
}
const text = (bar) => bar.children[0].textContent;

assert.strictEqual(run(true, 'auto', 'de-DE'), undefined, 'über https kein Hinweis');
assert.match(text(run(false, 'auto', 'de-DE')), /Bitte Home Assistant/);
assert.match(text(run(false, 'auto', 'fr-FR')), /Please open/);
assert.match(text(run(false, 'en', 'de-DE')), /Please open/, 'Option geht vor Browser');
assert.match(text(run(false, 'de', 'en-US')), /Bitte Home Assistant/, 'Option geht vor Browser');
const bar = run(false, 'de', 'de');
bar.children[1].click();
assert.ok(bar.removed, 'Schließen entfernt den Hinweis');
console.log('http-hint: ok');
