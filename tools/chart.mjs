#!/usr/bin/env node
/** Draws the chart in the post from benchmarks/buildings/second-elevator.csv, in English and Korean. */
import fs from 'node:fs';
import path from 'node:path';
import { root } from './sim-loader.mjs';

const wait = {};
for (const line of fs.readFileSync(path.join(root, 'benchmarks/buildings/second-elevator.csv'), 'utf8').trim().split('\n').slice(1)) {
    const [building, floor, seconds] = line.split(',');
    (wait[building] ||= [])[floor - 1] = Number(seconds);
}
const MIDDLE = 6;
const ORDER = ['store', 'office', 'apartment']; // top to bottom
const TEXT = {
    en: {
        title: 'Average wait with one elevator at the lobby, in seconds',
        axis: 'Floor where the other elevator waits',
        middle: 'Middle floor', store: 'Store', office: 'Office', apartment: 'Apartments',
    },
    ko: {
        title: '한 대가 로비에 있을 때 평균 대기 시간 (초)',
        axis: '다른 한 대가 기다리는 층',
        middle: '중간층', store: '백화점', office: '회사', apartment: '아파트',
    },
};
const W = 480, H = 330, L = 30, R = 396, T = 58, B = 268, MAX = 8;
const x = floor => L + 10 + ((floor - 1) / 9) * (R - L - 20);
const y = v => B - (v / MAX) * (B - T);

for (const [lang, t] of Object.entries(TEXT)) {
    const line = id => `<path class="line ${id}" d="${wait[id].map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
    const at = id => wait[id][MIDDLE - 1];
    const dot = id => `<circle class="dot ${id}" cx="${x(MIDDLE).toFixed(1)}" cy="${y(at(id)).toFixed(1)}" r="5"/>`;
    const value = id => `<text class="b" x="${(x(MIDDLE) + 8).toFixed(1)}" y="${(y(at(id)) + (id === 'apartment' ? 20 : -9)).toFixed(1)}">${at(id).toFixed(1)}</text>`;
    const name = id => `<text class="b" x="${R - 2}" y="${(y(wait[id][9]) + 4).toFixed(1)}">${t[id]}</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t.title}">
<style>text{font-family:'IBM Plex Sans KR','Helvetica Neue',Arial,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:13px;fill:#525252}.bg{fill:#fafafa}.grid{stroke:#e5e5e5}.mid{stroke:#a3a3a3;stroke-dasharray:3 4}.line{fill:none;stroke-width:2;stroke-linejoin:round}.line.apartment{stroke:#257de0}.line.office{stroke:#f47230}.line.store{stroke:#00b894}.dot{stroke:#fafafa;stroke-width:2}.dot.apartment{fill:#257de0}.dot.office{fill:#f47230}.dot.store{fill:#00b894}.t{font-size:15px;fill:#171717}.b{font-weight:600;fill:#171717}@media(prefers-color-scheme:dark){text{fill:#a3a3a3}.bg{fill:#0a0a0a}.grid{stroke:#262626}.mid{stroke:#525252}.dot{stroke:#0a0a0a}.line.apartment{stroke:#338ced}.dot.apartment{fill:#338ced}.line.office{stroke:#e76624}.dot.office{fill:#e76624}.line.store{stroke:#00a888}.dot.store{fill:#00a888}.t,.b{fill:#f5f5f5}}</style>
<rect class="bg" width="${W}" height="${H}"/>
<text class="t" x="0" y="16">${t.title}</text>
${[0, 2, 4, 6, 8].map(v => `<line class="grid" x1="${L}" x2="${R - 10}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('\n')}
<line class="mid" x1="${x(MIDDLE).toFixed(1)}" x2="${x(MIDDLE).toFixed(1)}" y1="${T - 8}" y2="${B}"/>
<text x="${x(MIDDLE).toFixed(1)}" y="${T - 14}" text-anchor="middle">${t.middle}</text>
${wait.store.map((_, i) => `<text x="${x(i + 1).toFixed(1)}" y="288" text-anchor="middle">${i + 1}</text>`).join('')}
<text x="${((L + R) / 2).toFixed(1)}" y="314" text-anchor="middle">${t.axis}</text>
${ORDER.map(line).join('\n')}
${ORDER.map(dot).join('\n')}
${ORDER.map(value).join('\n')}
${ORDER.map(name).join('\n')}
</svg>
`;
    fs.mkdirSync(path.join(root, 'charts'), { recursive: true });
    fs.writeFileSync(path.join(root, 'charts', `by-building${lang === 'en' ? '' : `_${lang}`}.svg`), svg);
}
