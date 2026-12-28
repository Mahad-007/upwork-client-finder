#!/usr/bin/env node
// Published contacts from public registries, and domain registration facts.
//   node scripts/registries.mjs github <user>     the email the user chose to make public on their profile, name, company, blog
//   node scripts/registries.mjs npm <package>     maintainers' published emails, homepage
//   node scripts/registries.mjs pypi <package>    author/maintainer email, homepage
//   node scripts/registries.mjs pgp <domain|name>   names and emails people published in their PGP keys (keyserver.ubuntu.com)
//   node scripts/registries.mjs rdap <domain>     registration date, registrar, registrant org if not redacted (mostly is)
// Commit-metadata emails are deliberately not read: people often expose them by accident (see references/rules.md).
const [kind, q] = process.argv.slice(2);
const H = { 'user-agent': 'upwork-client-finder', accept: 'application/json' };
const j = async (u, h = H) => { const r = await fetch(u, { headers: h, signal: AbortSignal.timeout(20_000), redirect: 'follow' }); if (!r.ok) throw new Error(`HTTP ${r.status} for ${u}`); return r.json(); };
let out;
try {
  if (kind === 'github') {
    const u = await j(`https://api.github.com/users/${encodeURIComponent(q)}`, { ...H, accept: 'application/vnd.github+json', ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) });
    out = { source: u.html_url, name: u.name, company: u.company, blog: u.blog || null, location: u.location, bio: u.bio, email: u.email ?? null, twitter: u.twitter_username ? `https://x.com/${u.twitter_username}` : null };
  } else if (kind === 'npm') {
    const p = await j(`https://registry.npmjs.org/${encodeURIComponent(q).replace('%40', '@')}`);
    out = { source: `https://www.npmjs.com/package/${q}`, homepage: p.homepage ?? null, repository: p.repository?.url ?? null, author: p.author ?? null, maintainers: (p.maintainers ?? []).map((m) => ({ name: m.name, email: m.email })) };
  } else if (kind === 'pypi') {
    const p = (await j(`https://pypi.org/pypi/${encodeURIComponent(q)}/json`)).info;
    out = { source: p.package_url, author: p.author, authorEmail: p.author_email || null, maintainer: p.maintainer, maintainerEmail: p.maintainer_email || null, homepage: p.home_page || p.project_urls?.Homepage || null };
  } else if (kind === 'pgp') {
    const r = await fetch(`https://keyserver.ubuntu.com/pks/lookup?op=vindex&options=mr&search=${encodeURIComponent(q)}`, { headers: H, signal: AbortSignal.timeout(20_000) });
    const text = r.ok ? await r.text() : '';
    const uids = [...text.matchAll(/^uid:([^:]*):/gm)].map((m) => decodeURIComponent(m[1]));
    const want = q.includes('.') ? q.toLowerCase() : null;
    const keys = uids.map((u) => ({ uid: u, email: u.match(/<([^>]+@[^>]+)>/)?.[1]?.toLowerCase() ?? null })).filter((k) => !want || k.email?.endsWith('@' + want) || k.email?.endsWith('.' + want));
    out = { source: `https://keyserver.ubuntu.com/pks/lookup?op=vindex&search=${encodeURIComponent(q)}`, keys: keys.slice(0, 20), note: r.ok ? null : r.status === 404 ? "no keys" : `keyserver said HTTP ${r.status} (500 usually means too many matches: search a fuller name or address)` };
  } else if (kind === 'rdap') {
    const d = await j(`https://rdap.org/domain/${encodeURIComponent(q)}`, { ...H, accept: 'application/rdap+json' });
    const ev = (a) => d.events?.find((e) => e.eventAction === a)?.eventDate?.slice(0, 10) ?? null;
    const vcard = (role) => { const e = d.entities?.find((x) => x.roles?.includes(role)); const v = e?.vcardArray?.[1] ?? []; const f = (k) => v.find((x) => x[0] === k)?.[3] ?? null; return e ? { name: f('fn'), org: f('org'), email: f('email'), country: v.find((x) => x[0] === 'adr')?.[1]?.cc ?? null } : null; };
    out = { source: `https://rdap.org/domain/${q}`, registered: ev('registration'), expires: ev('expiration'), registrar: vcard('registrar')?.name ?? null, registrant: vcard('registrant'), note: 'registrant details are usually redacted; use the date to check a company\'s age, not to find an email' };
  } else { console.error('usage: registries.mjs github <user> | npm <pkg> | pypi <pkg> | pgp <domain|name> | rdap <domain>'); process.exit(2); }
} catch (e) { out = { error: e.message }; }
console.log(JSON.stringify(out, null, 2));
