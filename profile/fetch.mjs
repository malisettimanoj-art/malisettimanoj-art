import { mkdir, writeFile } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping GitHub profile fetch.');
  process.exit(0);
}

const config = await import('./config.json', { with: { type: 'json' } }).then((m) => m.default);
const query = `
  query($login: String!) {
    user(login: $login) {
      login
      name
      bio
      location
      avatarUrl
      repositories(first: 100, ownerAffiliations: OWNER, orderBy: {field: UPDATED_AT, direction: DESC}) {
        nodes { name url description stargazerCount forkCount primaryLanguage { name } updatedAt }
      }
      contributionsCollection {
        contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
      }
    }
  }`;

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'profile-cards',
  },
  body: JSON.stringify({ query, variables: { login: config.username } }),
});
if (!response.ok) throw new Error(`GitHub GraphQL request failed: ${response.status} ${await response.text()}`);
const result = await response.json();
if (result.errors) throw new Error(`GitHub GraphQL error: ${JSON.stringify(result.errors)}`);
if (!result.data?.user) throw new Error(`GitHub user not found: ${config.username}`);

await mkdir(new URL('./data/', import.meta.url), { recursive: true });
await writeFile(new URL('./data/github.json', import.meta.url), `${JSON.stringify(result.data.user, null, 2)}\n`);
console.log(`Fetched public GitHub data for ${config.username}.`);
