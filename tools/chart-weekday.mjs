#!/usr/bin/env node
/** Draws the chart in the post from benchmarks/weekday-n100/summary.json, in English and Korean. */
import fs from 'node:fs';
import path from 'node:path';
import { root } from './sim-loader.mjs';

const { rules } = JSON.parse(fs.readFileSync(path.join(root, 'benchmarks/weekday-n100/summary.json'), 'utf8'));
const TEXT = {
    en: {
        title: 'Average wait by hour of the day, in seconds',
        lines: { stay: 'Stay put', lobby: 'All to lobby', cover: 'One at lobby,|rest spread' },
        hours: { 6: '6am', 9: '9am', 12: 'noon', 15: '3pm', 18: '6pm', 21: '9pm' },
    },
    ko: {
        title: '시간대별 평균 대기 시간 (초)',
        lines: { stay: '그 자리에', lobby: '모두 로비로', cover: '한 대만 로비,|나머지는 나눠서' },
        hours: { 6: '6시', 9: '9시', 12: '12시', 15: '15시', 18: '18시', 21: '21시' },
    },
};
const W = 480, H = 310, L = 30, R = 376, T = 44, B = 278, MAX = 16;
const x = hour => L + ((hour - 6) / 17) * (R - L);
const y = v => B - (v / MAX) * (B - T);

for (const [lang, t] of Object.entries(TEXT)) {
    const line = id => rules[id].waitByHour.map((v, i) => `${i ? 'L' : 'M'}${x(i + 6).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const label = id => {
        const v = rules[id].waitByHour[17];
        const parts = t.lines[id].split('|');
        const y0 = y(v) + 5 - (parts.length - 1) * 8;
        return parts.map((p, i) => `<text class="${id === 'cover' ? 'b' : 'n'}" x="${R + 8}" y="${(y0 + i * 17).toFixed(1)}">${p}</text>`).join('');
    };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t.title}">
<style>text{font-family:'IBM Plex Sans KR','Helvetica Neue',Arial,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:13px;fill:#525252}.bg{fill:#fafafa}.grid{stroke:#e5e5e5}path{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.stay{stroke:#8a8a8a;stroke-dasharray:2 5}.lobby{stroke:#737373}.cover{stroke:#171717;stroke-width:3}.t{font-size:15px;fill:#171717}.b{font-weight:600;fill:#171717}@media(prefers-color-scheme:dark){text{fill:#a3a3a3}.bg{fill:#0a0a0a}.grid{stroke:#262626}.stay{stroke:#8a8a8a}.lobby{stroke:#a3a3a3}.cover{stroke:#f5f5f5}.t,.b{fill:#f5f5f5}}</style>
<rect class="bg" width="${W}" height="${H}"/>
<text class="t" x="0" y="16">${t.title}</text>
${[0, 5, 10, 15].map(v => `<line class="grid" x1="${L}" x2="${R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('\n')}
${Object.entries(t.hours).map(([h, s]) => `<text x="${x(+h).toFixed(1)}" y="302" text-anchor="${h === '6' ? 'start' : 'middle'}">${s}</text>`).join('')}
${['stay', 'lobby', 'cover'].map(id => `<path class="${id}" d="${line(id)}"/>${label(id)}`).join('\n')}
</svg>
`;
    fs.mkdirSync(path.join(root, 'charts'), { recursive: true });
    fs.writeFileSync(path.join(root, 'charts', `wait-by-hour${lang === 'en' ? '' : `_${lang}`}.svg`), svg);
}
