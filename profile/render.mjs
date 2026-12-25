import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const root = new URL('../', import.meta.url);
const profileUrl = new URL('./', import.meta.url);
const config = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
const dataUrl = new URL('./data/github.json', import.meta.url);
const hasData = existsSync(dataUrl);
const github = hasData ? JSON.parse(await readFile(dataUrl, 'utf8')) : null;
const sample = !github;

const palette = {
  light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', secondary: '#7A5E5A', squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'] },
  dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', secondary: '#A98F8B', squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'] },
};

const escapeXml = (value) => String(value ?? '').replace(/[<>&"']/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]);
const avatarCandidates = [new URL('./avatar.jpg', import.meta.url), new URL('./avatar.jpg.jpeg', import.meta.url)];
const avatarUrl = avatarCandidates.find((url) => existsSync(url));
if (!avatarUrl) throw new Error('profile/avatar.jpg (or avatar.jpg.jpeg) not found.');
const avatar = await sharp(await readFile(avatarUrl)).resize(40, 40, { fit: 'cover' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });

const avatarShades = ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#C80F16', '#9A0B10', '#65080C'];
const avatarSquares = [];
for (let y = 0; y < 40; y++) {
  for (let x = 0; x < 40; x++) {
    const i = (y * 40 + x) * avatar.info.channels;
    const r = avatar.data[i], g = avatar.data[i + 1], b = avatar.data[i + 2];
    const luminance = (r * 299 + g * 587 + b * 114) / 1000;
    const shade = Math.min(6, Math.floor(luminance / 256 * 7));
    avatarSquares.push(`<rect x="${x * 4.1}" y="${y * 4.1}" width="3.55" height="3.55" rx=".55" fill="${avatarShades[6 - shade]}" style="animation-delay:${((x + y) % 11) * 90}ms"/>`);
  }
}

const fontSource = new URL('./node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', root);
const fontText = [config.headerName, config.role, config.location, ...(config.about ?? []), ...(config.stack ?? []), ...(config.projects ?? []).flatMap((p) => [p.name, p.description]), 'Sample data', 'Repositories', 'Contributions', 'Stack', 'Projects'].join(' ') + ' 0123456789';
const fontBuffer = await subsetFont(await readFile(fontSource), fontText, { targetFormat: 'woff2' });
const fontBase64 = fontBuffer.toString('base64');

const iconFor = (name) => {
  const normalized = name.replace(/[^a-z0-9]/gi, '');
  const aliases = { JavaScript: 'Javascript', HTML5: 'Html5', CSS3: 'Css3', SQLite: 'Sqlite', MySQL: 'Mysql', Git: 'Git', Linux: 'Linux', 'Node.js': 'Nodedotjs', 'VS Code': 'Visualstudiocode', C: 'C', Java: 'Openjdk', PyQt6: 'Qt' };
  const key = `si${aliases[name] ?? normalized}`;
  return icons[key]?.path;
};

const contributionWeeks = github?.contributionsCollection?.contributionCalendar?.weeks ?? [];
const contributionDays = contributionWeeks.flatMap((week) => week.contributionDays).slice(-364);
const repos = github?.repositories?.nodes ?? [];
const statRepos = repos.length || 12;
const contributions = github?.contributionsCollection?.contributionCalendar?.totalContributions ?? 248;

const cardFrame = (p, body, title, duration = 12) => `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${title === 'projects' ? 360 : title === 'hero' ? 320 : 280}" viewBox="0 0 900 ${title === 'projects' ? 360 : title === 'hero' ? 320 : 280}" role="img" aria-label="${escapeXml(title)} profile card">
<defs><style>
@font-face{font-family:'JetBrains Mono';src:url(data:font/woff2;base64,${fontBase64}) format('woff2');font-weight:100 800}
.mono{font-family:'JetBrains Mono',monospace}.label{fill:${p.secondary};font-size:14px}.title{fill:${p.text};font-size:28px;font-weight:700}.body{fill:${p.text};font-size:16px}.small{fill:${p.secondary};font-size:12px}
@keyframes drift{0%,100%{opacity:.72;transform:translateY(0)}50%{opacity:1;transform:translateY(-3px)}}@keyframes breathe{0%,100%{opacity:.78}50%{opacity:1}}
.sq{animation:drift ${duration}s ease-in-out infinite}.pulse{animation:breathe ${duration + 2}s ease-in-out infinite}
</style></defs>
<rect width="100%" height="100%" rx="22" fill="${p.card}" stroke="${p.border}" stroke-width="2"/>
${body}</svg>`;

const heroBody = (p) => `
  <g transform="translate(28,28)">${avatarSquares.map((s) => s.replace('style="animation-delay:', 'class="sq" style="animation-delay:')).join('')}</g>
  <text class="mono title" x="230" y="82">${escapeXml(config.headerName)}</text>
  <text class="mono body" x="230" y="118">${escapeXml(config.role)}</text>
  <text class="mono small" x="230" y="148">${escapeXml(config.location)}</text>
  ${config.about.slice(0, 3).map((line, i) => `<text class="mono small" x="230" y="${188 + i * 24}">• ${escapeXml(line)}</text>`).join('')}
  ${sample ? '<rect x="730" y="24" width="142" height="28" rx="14" fill="' + p.border + '"/><text class="mono small" x="801" y="43" text-anchor="middle">Sample data</text>' : ''}
`;

const activityBody = (p) => {
  const days = contributionDays.length ? contributionDays : Array.from({ length: 364 }, (_, i) => ({ contributionCount: (i * 17 + i * i) % 5 }));
  let squares = '';
  days.forEach((day, i) => {
    const count = day.contributionCount ?? 0;
    const level = count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4;
    const week = Math.floor(i / 7);
    const row = i % 7;
    squares += `<rect class="sq" x="${week * 11}" y="${row * 11}" width="8" height="8" rx="2" fill="${p.squares[level]}" style="animation-delay:${(i % 13) * 80}ms"/>`;
  });
  return `<g transform="translate(36,58)">${squares}</g><text class="mono title" x="36" y="34">CONTRIBUTIONS</text><text class="mono small" x="730" y="34">${contributions} total · ${statRepos} repositories</text>`;
};

const stackBody = (p) => {
  const items = config.stack.slice(0, 12);
  return `<text class="mono title" x="36" y="42">STACK</text>${items.map((item, i) => {
    const x = 36 + (i % 6) * 138;
    const y = 70 + Math.floor(i / 6) * 92;
    const path = iconFor(item);
    return `<g class="pulse" style="animation-delay:${i * 100}ms"><rect x="${x}" y="${y}" width="118" height="72" rx="14" fill="${p.card}" stroke="${p.border}"/>${path ? `<path d="${path}" transform="translate(${x + 12} ${y + 15}) scale(.075)" fill="${p.text}"/>` : ''}<text class="mono small" x="${x + 62}" y="${y + 58}" text-anchor="middle">${escapeXml(item)}</text></g>`;
  }).join('')}`;
};

const projectsBody = (p) => `<text class="mono title" x="36" y="42">PROJECTS</text>${config.projects.slice(0, 4).map((project, i) => {
  const y = 68 + i * 68;
  const count = 8 + (i * 3) % 9;
  return `<g class="sq" style="animation-delay:${i * 180}ms"><rect x="36" y="${y}" width="828" height="54" rx="12" fill="${p.card}" stroke="${p.border}"/>${Array.from({ length: count }, (_, j) => `<rect x="${56 + j * 9}" y="${y + 13}" width="7" height="28" rx="2" fill="${p.squares[(j + i) % 5]}"/>`).join('')}<text class="mono body" x="155" y="${y + 24}">${escapeXml(project.name)}</text><text class="mono small" x="155" y="${y + 43}">${escapeXml(project.description)}</text></g>`;
}).join('')}`;

await mkdir(new URL('./cards/', import.meta.url), { recursive: true });
for (const mode of ['light', 'dark']) {
  const p = palette[mode];
  await writeFile(new URL(`./cards/${mode}-hero.svg`, import.meta.url), cardFrame(p, heroBody(p), 'hero', 12));
  await writeFile(new URL(`./cards/${mode}-activity.svg`, import.meta.url), cardFrame(p, activityBody(p), 'activity', 13));
  await writeFile(new URL(`./cards/${mode}-stack.svg`, import.meta.url), cardFrame(p, stackBody(p), 'stack', 11));
  await writeFile(new URL(`./cards/${mode}-projects.svg`, import.meta.url), cardFrame(p, projectsBody(p), 'projects', 14));
}

const readmeCards = ['hero', 'activity', 'stack', 'projects'].map((name) =>
  `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/dark-${name}.svg">\n  <img alt="${name} profile card" src="profile/cards/light-${name}.svg">\n</picture>`).join('\n\n');
await writeFile(new URL('../README.md', import.meta.url), `${readmeCards}\n`);

const previewCards = ['hero', 'activity', 'stack', 'projects'].map((name) =>
  `<section><h2>${name}</h2><div class="pair"><img src="../profile/cards/light-${name}.svg"><img src="../profile/cards/dark-${name}.svg"></div></section>`).join('');
await writeFile(new URL('../profile-preview.html', root), `<!doctype html><html><head><meta charset="utf-8"><title>Profile cards preview</title><style>body{margin:0;background:#ddd;font:16px system-ui;color:#222}main{max-width:960px;margin:auto;padding:24px}.pair{display:grid;gap:16px}img{width:100%;height:auto}section{margin-bottom:32px}</style></head><body><main><h1>Profile cards preview</h1>${previewCards}</main></body></html>\n`);
console.log(`Rendered profile cards${sample ? ' with sample data' : ''}.`);
