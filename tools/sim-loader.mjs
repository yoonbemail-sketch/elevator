/**
 * Loads script.js outside a browser, with a small stand-in for the page, so the
 * benchmarks run the same code as the live demo. Needs only Node, no packages.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Starting values of the controls that script.js reads, taken from index.html. */
function controlDefaults() {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const values = {};
    for (const tag of html.match(/<input\b[^>]*>/g) || []) {
        const id = /\bid="([^"]+)"/.exec(tag);
        const value = /\bvalue="([^"]*)"/.exec(tag);
        if (id && value) values[id[1]] = value[1];
    }
    for (const [, id, body] of html.matchAll(/<select\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
        const options = [...body.matchAll(/<option\b([^>]*)>/g)].map(m => m[1]);
        const chosen = options.find(o => /\bselected\b/.test(o)) || options[0] || '';
        values[id] = (/\bvalue="([^"]*)"/.exec(chosen) || [])[1] || '';
    }
    return values;
}

function fakeElement(value = '') {
    const props = {
        value,
        textContent: '',
        innerHTML: '',
        children: [],
        dataset: {},
        style: { setProperty() {} },
        classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } },
    };
    return new Proxy(function () {}, {
        get(_, key) {
            if (key in props) return props[key];
            if (key === Symbol.toPrimitive) return () => '';
            if (key === 'querySelectorAll') return () => [];
            if (key === 'querySelector') return () => fakeElement();
            if (key === 'getBoundingClientRect') return () => ({ width: 0, height: 0 });
            return () => undefined;
        },
        set(_, key, v) {
            props[key] = v;
            return true;
        },
    });
}

export function loadSim() {
    const defaults = controlDefaults();
    const byId = {};
    const document = {
        getElementById(id) {
            if (!byId[id]) byId[id] = fakeElement(defaults[id] ?? '');
            return byId[id];
        },
        querySelector: () => fakeElement(),
        querySelectorAll: () => [],
        createElement: () => fakeElement(),
        documentElement: fakeElement(),
        body: fakeElement(),
    };
    const window = { location: { search: '' }, innerWidth: 1200, innerHeight: 800, addEventListener() {} };
    window.self = window;
    window.top = window;
    const localStorage = { getItem: () => null, setItem() {} };
    const scope = {
        OPTIMIZED_PARKING_DATA: JSON.parse(fs.readFileSync(path.join(root, 'data', 'optimized-parking.json'), 'utf8')),
    };
    const code = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
    // eslint-disable-next-line no-new-func
    const run = new Function('window', 'document', 'navigator', 'localStorage', 'globalThis', `${code}\nreturn globalThis.ElevatorSim;`);
    return run(window, document, { clipboard: null }, localStorage, scope);
}
