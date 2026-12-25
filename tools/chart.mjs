#!/usr/bin/env node
/** Draws the chart in the post from benchmarks/placements/second-elevator.csv, in English and Korean. */
import fs from 'node:fs';
import path from 'node:path';
import { root } from './sim-loader.mjs';

const wait = fs.readFileSync(path.join(root, 'benchmarks/placements/second-elevator.csv'), 'utf8')
    .trim().split('\n').slice(1).map(l => Number(l.split(',')[1])); // floor 1 first
const MIDDLE = 11;
const MODEL = 14;
const TEXT = {
    en: {
        title: 'Average wait with one elevator at the lobby, in seconds',
        axis: 'Floor where the other elevator waits',
        lobby: 'Also at the lobby', middle: 'Middle floor', model: 'Model’s choice',
    },
    ko: {
        title: '한 대가 로비에 있을 때 평균 대기 시간 (초)',
        axis: '다른 한 대가 기다리는 층',
        lobby: '둘 다 로비', middle: '중간층', model: '최적화 모델의 층',
    },
};
const W = 480, H = 330, L = 30, R = 466, T = 44, B = 268, MAX = 12;
const x = floor => L + 10 + ((floor - 1) / (wait.length - 1)) * (R - L - 20);
const y = v => B - (v / MAX) * (B - T);
const at = floor => wait[floor - 1];

for (const [lang, t] of Object.entries(TEXT)) {
    const line = wait.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const dot = (floor, cls) => `<circle class="${cls}" cx="${x(floor).toFixed(1)}" cy="${y(at(floor)).toFixed(1)}" r="5"/>`;
    const label = (floor, name, dx, dy, anchor, cls) =>
        `<text class="${cls}" x="${(x(floor) + dx).toFixed(1)}" y="${(y(at(floor)) + dy).toFixed(1)}" text-anchor="${anchor}">${name}: ${at(floor).toFixed(1)}</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t.title}">
<style>text{font-family:'IBM Plex Sans KR','Helvetica Neue',Arial,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:13px;fill:#525252}.bg{fill:#fafafa}.grid{stroke:#e5e5e5}.line{fill:none;stroke:#171717;stroke-width:2;stroke-linejoin:round}.d{fill:#737373;stroke:#fafafa;stroke-width:2}.m{fill:#171717;stroke:#fafafa;stroke-width:2}.t{font-size:15px;fill:#171717}.b{font-weight:600;fill:#171717}@media(prefers-color-scheme:dark){text{fill:#a3a3a3}.bg{fill:#0a0a0a}.grid{stroke:#262626}.line{stroke:#f5f5f5}.d{fill:#a3a3a3;stroke:#0a0a0a}.m{fill:#f5f5f5;stroke:#0a0a0a}.t,.b{fill:#f5f5f5}}</style>
<rect class="bg" width="${W}" height="${H}"/>
<text class="t" x="0" y="16">${t.title}</text>
${[0, 3, 6, 9, 12].map(v => `<line class="grid" x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('\n')}
${[1, 5, 10, 15, 20].map(f => `<text x="${x(f).toFixed(1)}" y="288" text-anchor="middle">${f}</text>`).join('')}
<text x="${(L + R) / 2}" y="314" text-anchor="middle">${t.axis}</text>
<path class="line" d="${line}"/>
${dot(1, 'd')}${dot(MODEL, 'd')}${dot(MIDDLE, 'm')}
${label(1, t.lobby, 12, 0, 'start', 'n')}
${label(MIDDLE, t.middle, 0, 26, 'middle', 'b')}
${label(MODEL, t.model, -6, 26, 'start', 'n')}
</svg>
`;
    fs.mkdirSync(path.join(root, 'charts'), { recursive: true });
    fs.writeFileSync(path.join(root, 'charts', `second-elevator${lang === 'en' ? '' : `_${lang}`}.svg`), svg);
}
