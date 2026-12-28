#!/usr/bin/env node
// Turn one or more saved Upwork job records into a list of identity clues.
//   node scripts/clues.mjs job.json [other-job.json ...] [notes.txt ...]
// Each file is either the JSON an Upwork tool returned for a job (the Upwork MCP connector's find_jobs "get",
// or any object with a description), or plain text (a pasted job page). Output: JSON on stdout.
// Pass the main job first; add the client's OTHER jobs too: they often name the company when the main one doesn't.
import fs from 'node:fs';
import { emails, whatsapp, urls, domains, socials, orgCandidates, clientNames, signatures } from './lib/extract.mjs';
import { readJob } from './lib/job.mjs';

const files = process.argv.slice(2);
if (!files.length) { console.error('usage: clues.mjs <job.json|page.txt> [more ...]'); process.exit(2); }

const jobs = files.map((f) => ({ file: f, ...readJob(fs.readFileSync(f, 'utf8')) }));
const allText = jobs.map((j) => [j.title, j.description, ...(j.screening ?? []), ...(j.attachments ?? []).map((a) => a.name)].join('\n')).join('\n\n');
const reviewText = jobs.flatMap((j) => j.reviews ?? []);
const main = jobs[0];

const clues = {
  job: { id: main.id, url: main.url, title: main.title, country: main.country, city: main.city, timezone: main.timezone, clientCompanyId: main.clientCompanyId, record: main.record },
  // Company names the client wrote about themselves, across every job given.
  orgCandidates: orgCandidates(allText),
  // Who the freelancers say they worked with ("Dr. Ahmed"): first names, sometimes a title.
  clientNames: clientNames(reviewText),
  // Sign-offs in the posts ("Thanks, Mike", "- Sarah, CEO"): the poster's own name.
  signatures: signatures(allText),
  // Contacts written straight into a post (rare: Upwork strips most).
  emails: emails(allText),
  whatsapp: whatsapp(allText),
  links: urls(allText),
  domains: domains(allText),
  socials: socials(allText),
  attachments: jobs.flatMap((j) => (j.attachments ?? []).map((a) => ({ ...a, fromJob: j.id ?? j.file }))),
  // Shared links worth opening: file transfers and docs often carry logos, letterheads and author names.
  sharedFiles: urls(allText).filter((u) => /we\.tl|wetransfer\.com|drive\.google\.com|docs\.google\.com|dropbox\.com|box\.com|figma\.com|canva\.com|notion\.(so|site)|loom\.com/i.test(u)),
  // The client's other jobs to fetch next if no company is named yet.
  otherJobs: [...new Map(jobs.flatMap((j) => j.otherJobs ?? []).map((x) => [x.id, x])).values()].filter((x) => !jobs.some((j) => String(j.id) === String(x.id))),
  pastProjects: [...new Set(jobs.flatMap((j) => j.history ?? []))],
  reviewTitles: [...new Set(reviewText.map((r) => r.title).filter(Boolean))],
};
console.log(JSON.stringify(clues, null, 2));
