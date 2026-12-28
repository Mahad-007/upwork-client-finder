#!/usr/bin/env node
// Checks a finished result against the rules and prints a short contact card.
//   node scripts/report.mjs result.json [--json]
// Fails (exit 1) when a contact has no source page, an email isn't on a published page, "best" isn't the best
// channel found, or confidence is claimed without the evidence to back it.
import fs from 'node:fs';
import dns from 'node:dns/promises';

const RANK = { email: 0, whatsapp: 1, linkedin: 2, phone: 3, 'contact-form': 4, other: 5 };

export function check(r) {
  const errors = [];
  if (!r?.job?.url) errors.push('job.url is missing');
  for (const k of ['client', 'contacts', 'evidence']) if (r?.[k] == null) errors.push(`${k} is missing`);
  const contacts = r?.contacts ?? [];
  contacts.forEach((c, i) => {
    if (!RANK.hasOwnProperty(c.type)) errors.push(`contacts[${i}].type "${c.type}" is not one of ${Object.keys(RANK).join(', ')}`);
    if (!/^https?:\/\//.test(c.source ?? '')) errors.push(`contacts[${i}] (${c.value}) has no source URL: only published contacts count`);
    if (!['person', 'company', 'third-party'].includes(c.publishedBy)) errors.push(`contacts[${i}].publishedBy must be person, company or third-party`);
    if (c.type === 'email' && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(c.value)) errors.push(`contacts[${i}] "${c.value}" is not an email address`);
    if (c.type === 'whatsapp' && !/^\+\d{7,15}$/.test(c.value)) errors.push(`contacts[${i}] WhatsApp must be +<country><number>, digits only`);
    if (c.guessed || /pattern|guess/i.test(c.how ?? '')) errors.push(`contacts[${i}] was guessed from a pattern: drop it`);
  });
  const sorted = [...contacts].sort((a, b) => RANK[a.type] - RANK[b.type] || (b.personal === true) - (a.personal === true) || (a.publishedBy === 'third-party') - (b.publishedBy === 'third-party'));
  if (contacts.length && !r.best) errors.push('best is missing');
  if (r?.best && sorted.length && RANK[r.best.type] > RANK[sorted[0].type]) errors.push(`best is a ${r.best.type} but a ${sorted[0].type} was found: email > WhatsApp > LinkedIn`);
  const ev = r?.evidence ?? [];
  if (r?.confidence === 'high' && ev.length < 2) errors.push('high confidence needs at least two independent clues in evidence');
  if (contacts.length && !ev.length) errors.push('contacts without evidence: say how the job leads to this company and person');
  if (!contacts.length && r?.confidence && r.confidence !== 'none') errors.push('no contacts: confidence must be "none"');
  return { errors, sorted };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) { console.error('usage: report.mjs result.json [--json]'); process.exit(2); }
  const r = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { errors, sorted } = check(r);
  for (const c of sorted.filter((c) => c.type === 'email' && c.receivesMail == null)) {
    try { c.receivesMail = (await dns.resolveMx(c.value.split('@')[1])).length > 0; } catch { c.receivesMail = false; }
  }
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ ok: !errors.length, errors, result: { ...r, contacts: sorted } }, null, 2)); process.exit(errors.length ? 1 : 0); }
  const c = r.client ?? {};
  const lines = [
    `# ${r.job?.title ?? 'Upwork job'}`, r.job?.url,
    '',
    `Client: ${[c.person, c.role].filter(Boolean).join(', ') || 'unknown'}${c.company ? ` at ${c.company}` : ''}${c.country ? ` (${[c.city, c.country].filter(Boolean).join(', ')})` : ''}`,
    c.website ? `Website: ${c.website}` : null, c.companyLinkedin ? `Company LinkedIn: ${c.companyLinkedin}` : null, c.personLinkedin ? `LinkedIn: ${c.personLinkedin}` : null,
    `Confidence: ${r.confidence}`,
    '',
    r.best ? `BEST: ${r.best.type} ${r.best.value}` : 'BEST: nothing published was found',
    ...sorted.map((x) => `- ${x.type}: ${x.value}${x.personal ? ' (personal)' : ''}${x.receivesMail === false ? ' (domain has no MX!)' : ''}\n  source: ${x.source} [published by ${x.publishedBy}${x.seen ? `, seen ${x.seen}` : ''}]`),
    '',
    'How we know:', ...(r.evidence ?? []).map((e, i) => `${i + 1}. ${e.clue} (${e.source})`),
    ...(r.ruledOut?.length ? ['', 'Ruled out:', ...r.ruledOut.map((x) => `- ${x.candidate}: ${x.why}`)] : []),
    ...(r.triedAndFailed?.length ? ['', 'Tried, nothing found:', ...r.triedAndFailed.map((t) => `- ${t}`)] : []),
    r.notes ? `\nNotes: ${r.notes}` : null,
  ].filter((l) => l !== null);
  console.log(lines.join('\n'));
  if (errors.length) { console.error('\nRESULT FAILS THE RULES:\n' + errors.map((e) => `- ${e}`).join('\n')); process.exit(1); }
}
