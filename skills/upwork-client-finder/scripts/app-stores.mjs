#!/usr/bin/env node
// Developer contacts from app store listings: for clients whose product is an app.
//   node scripts/app-stores.mjs play <package-or-play-url>     Google Play: the required developer contact email,
//                                                              website and privacy policy from the "App support" section
//   node scripts/app-stores.mjs ios <name|bundle-id|apps.apple.com url>   Apple: seller name and website (Apple shows no
//                                                              email; crawl the website with site-contacts.mjs)
// Google requires a developer email on every Play listing, so for app makers this is often the fastest published
// address. Only the listing's own support section counts: Play pages also show other developers' apps.
const [store, q] = process.argv.slice(2);
const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36', 'accept-language': 'en-US,en;q=0.9' };
if (!['play', 'ios'].includes(store) || !q) { console.error('usage: app-stores.mjs play <package-or-url> | ios <name|bundle-id|url>'); process.exit(2); }

const decode = (s) => s.replace(/\\u003d/g, '=').replace(/\\u0026/g, '&').replace(/&amp;/g, '&');

async function play(input) {
  const pkg = input.match(/[?&]id=([\w.]+)/)?.[1] ?? input.trim();
  const url = `https://play.google.com/store/apps/details?id=${encodeURIComponent(pkg)}&hl=en&gl=US`;
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) return { store: 'play', url, error: `HTTP ${res.status}` };
  const html = await res.text();
  const title = (html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] ?? html.match(/<title[^>]*>([^<]+)<\/title>/)?.[1])?.replace(/ - Apps on Google Play$/, '') ?? null;
  const developer = html.match(/href="\/store\/apps\/dev(?:eloper)?\?id=[^"]+"[^>]*>(?:<span>)?([^<]+)</)?.[1] ?? null;
  // The "App support" section links the email as mailto: and the website and privacy policy as plain links.
  const mailto = [...new Set([...html.matchAll(/href="mailto:([^"?]+)/gi)].map((m) => decodeURIComponent(m[1]).toLowerCase()))];
  const i = html.indexOf('App support');
  const section = i >= 0 ? html.slice(i, i + 6000) : '';
  const near = [...new Set([...section.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0].toLowerCase()))];
  const links = [...section.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => decode(m[1])).filter((h) => !/google\.com|gstatic|youtube\.com/.test(h));
  return { store: 'play', url, app: title && decode(title), developer: developer && decode(developer), emails: mailto.length ? mailto : near, website: links[0] ?? null, otherLinks: links.slice(1, 4) };
}

async function ios(input) {
  const id = input.match(/\/id(\d+)/)?.[1];
  const api = id ? `https://itunes.apple.com/lookup?id=${id}` : /^[\w-]+(\.[\w-]+){2,}$/.test(input) ? `https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(input)}` : `https://itunes.apple.com/search?term=${encodeURIComponent(input)}&entity=software&limit=5`;
  const res = await fetch(api, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) return { store: 'ios', api, error: `HTTP ${res.status}` };
  const results = (await res.json()).results ?? [];
  return { store: 'ios', api, apps: results.map((r) => ({ app: r.trackName, seller: r.sellerName, website: r.sellerUrl ?? null, developerPage: r.artistViewUrl, url: r.trackViewUrl, bundleId: r.bundleId, released: r.releaseDate?.slice(0, 10), updated: r.currentVersionReleaseDate?.slice(0, 10) })), note: 'Apple shows no email: run site-contacts.mjs on the website (Apple requires a support URL with real contact details)' };
}

console.log(JSON.stringify(store === 'play' ? await play(q) : await ios(q), null, 2));
