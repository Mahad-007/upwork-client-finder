#!/usr/bin/env node
// Prints the job's numeric id, ciphertext and clean URL for any Upwork job link.
//   node scripts/job-ref.mjs "<upwork job url>"
import { parseJobRef } from './lib/job.mjs';
const r = parseJobRef(process.argv[2]);
if (!r) { console.error('not an Upwork job link or id'); process.exit(1); }
console.log(JSON.stringify(r, null, 2));
