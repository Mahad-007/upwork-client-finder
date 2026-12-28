#!/usr/bin/env node
// Collects the contacts a company publishes on its own website.
//   node scripts/site-contacts.mjs <domain-or-url> [--max 12]
// Reads the home page, then the contact, about, team, imprint, legal and privacy pages it links to (plus the
// usual /contact and /about paths), and prints every email, WhatsApp number, phone and social profile found,
// each with the page it came from, plus whether the domain receives mail (MX). It never builds or guesses an
// address: only what is written on the site counts.
import dns from 'node:dns/promises';
import { emails, whatsapp, phones, socials, baseDomain } from './lib/extract.mjs';

const args = process.argv.slice(2);
const mi = args.indexOf('--max');
const MAX = mi >= 0 ? Number(args.splice(mi, 2)[1]) : 12;
const input = args[0];
if (!input) { console.error('usage: site-contacts.mjs <domain-or-url> [--max 12]'); process.exit(2); }
const start = /^https?:/.test(input) ? input : `https://${input}`;
const host = new URL(start).hostname;
const base = baseDomain(host);
const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', accept: 'text/html,*/*' };
const INTERESTING = /(contact|about|team|people|leadership|founder|company|imprint|impressum|legal|privacy|terms|support|kontakt|nosotros|equipe|who-we-are|our-story)/i;

async function page(url) {
  try {
    const res = await fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/html|text/.test(type)) return { url, status: res.status, html: '' };
    return { url: res.url, status: res.status, html: (await res.text()).slice(0, 2_000_000) };
  } catch (e) { return { url, status: 0, html: '', error: e.message }; }
}

const seen = new Set(), queue = [start, `https://${host}/contact`, `https://${host}/contact-us`, `https://${host}/about`];
const found = { emails: new Map(), whatsapp: new Map(), phones: new Map(), linkedinPeople: new Map(), linkedinCompanies: new Map(), otherSocials: new Map() };
const add = (map, key, src) => { if (!map.has(key)) map.set(key, src); };
const pages = [];

while (queue.length && pages.length < MAX) {
  const u = queue.shift().replace(/#.*$/, '');
  if (seen.has(u)) continue;
  seen.add(u);
  const p = await page(u);
  pages.push({ url: p.url, status: p.status });
  if (!p.html) continue;
  const html = p.html;
  for (const e of emails(html)) add(found.emails, e, p.url);
  for (const w of whatsapp(html)) add(found.whatsapp, w, p.url);
  for (const t of phones(html)) add(found.phones, t, p.url);
  const s = socials(html);
  for (const x of s.linkedinPeople) add(found.linkedinPeople, x, p.url);
  for (const x of s.linkedinCompanies) add(found.linkedinCompanies, x, p.url);
  for (const x of s.other) add(found.otherSocials, x, p.url);
  for (const m of html.matchAll(/href="([^"#]+)"/gi)) {
    let v; try { v = new URL(m[1], p.url); } catch { continue; }
    if (baseDomain(v.hostname) === base && INTERESTING.test(v.pathname) && !seen.has(v.href) && !/\.(pdf|jpe?g|png|zip)$/i.test(v.pathname)) queue.push(v.href);
  }
}

let mx = [];
try { mx = (await dns.resolveMx(base)).sort((a, b) => a.priority - b.priority).map((r) => r.exchange); } catch {}
const list = (map) => [...map.entries()].map(([value, source]) => ({ value, source }));
const all = list(found.emails);
console.log(JSON.stringify({
  domain: base,
  receivesMail: mx.length > 0, mx,
  // Addresses on the company's own domain first: those are the ones to use.
  emails: [...all.filter((e) => baseDomain(e.value.split('@')[1]) === base), ...all.filter((e) => baseDomain(e.value.split('@')[1]) !== base).map((e) => ({ ...e, offDomain: true }))],
  whatsapp: list(found.whatsapp), phones: list(found.phones),
  linkedinPeople: list(found.linkedinPeople), linkedinCompanies: list(found.linkedinCompanies), otherSocials: list(found.otherSocials),
  pagesRead: pages,
}, null, 2));
