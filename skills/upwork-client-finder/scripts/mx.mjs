#!/usr/bin/env node
// Checks that an address's domain receives mail (has MX records).
//   node scripts/mx.mjs <email-or-domain> [...]
// This only says the domain takes mail. It never probes the mailbox (no SMTP RCPT checks) and it is not a reason to
// trust an address: an address counts only when the person or company published it.
import dns from 'node:dns/promises';
const out = [];
for (const x of process.argv.slice(2)) {
  const domain = x.includes('@') ? x.split('@')[1] : x;
  let mx = [];
  try { mx = (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority).map((r) => r.exchange); } catch {}
  const provider = mx.some((m) => /google|gmail/i.test(m)) ? 'Google Workspace' : mx.some((m) => /outlook|microsoft/i.test(m)) ? 'Microsoft 365' : mx.some((m) => /zoho/i.test(m)) ? 'Zoho' : mx.length ? 'other' : null;
  out.push({ input: x, domain, receivesMail: mx.length > 0, provider, mx });
}
console.log(JSON.stringify(out, null, 2));
