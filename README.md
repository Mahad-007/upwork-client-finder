<p align="center"><img src="assets/banner.png" alt="upwork-client-finder: paste an Upwork job, get the client's contact" width="100%"></p>

<p align="center">
  <a href="https://github.com/Mahad-007/upwork-client-finder/actions/workflows/test.yml"><img src="https://github.com/Mahad-007/upwork-client-finder/actions/workflows/test.yml/badge.svg" alt="tests"></a>
  <img src="https://img.shields.io/badge/agent%20skill-SKILL.md-black" alt="Agent Skill">
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="zero dependencies">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT">
</p>

# upwork-client-finder

An agent skill for Claude Code, Codex, Cursor and Gemini CLI. Paste an Upwork job link; get back **who posted it** and
**how to reach them**: the company, the person, and the contact details they published themselves, ranked
**email > WhatsApp > LinkedIn**, each with the page it came from and the chain of evidence.

```text
You:   Find the client's email for https://www.upwork.com/jobs/~02...
Agent: Karim S., Managing Partner at Fennel Health (Cairo). Confidence: high.
       BEST: email karim.s@fennel.example, from his own LinkedIn hiring post
       How we know: 1. their other job says "We are Fennel, a healthcare agency" 2. same city and industry
       3. reviews call the client "Dr. Karim"; he's the pharmacist partner 4. he published the address himself
```

## Why it works
Upwork hides the client's name. Clients leak it anyway, in places nobody reads:

| Where | Example |
|---|---|
| Their **other job posts** | "We are Fennel, a healthcare marketing agency…" |
| **Attachments** | a title slide reading "NORTHWIND DIGITAL presents", a logo, a letterhead, the file's author field |
| **Files they share** | WeTransfer and Drive decks with the same |
| **Reviews of them** | "It was a pleasure working with Dr. Karim" |
| **The product they describe** | an app name, a store listing, a unique phrase |

The skill follows those clues to a company, then to the person, then to a contact **they published**.

## Install
```bash
npx skills add Mahad-007/upwork-client-finder
```
Claude Code plugin: `/plugin marketplace add Mahad-007/upwork-client-finder` then
`/plugin install upwork-client-finder@upwork-client-finder`. More options in [INSTALL.md](INSTALL.md).

Works best with the **Upwork MCP connector** (full job data, attachments, reviews, the client's other jobs) and a Chrome
signed in to LinkedIn for read-only lookups. Without them it works from pasted job text and the open web.

## What's inside
```
skills/upwork-client-finder/
  SKILL.md                 the method, step by step
  references/method.md     clue sources, agency-vs-brand, confidence, a worked example
  references/rules.md      what counts as a contact; Upwork and privacy rules
  references/result.schema.json
  scripts/                 Node 22+, zero dependencies
    job-ref.mjs            any Upwork job link -> id + clean URL
    clues.mjs              job record(s) -> company names, client names, links, shared files, other jobs
    attachments.mjs        docx/pptx/xlsx/pdf -> author/company fields, slide text, links, extracted logos
    fetch-shared.mjs       WeTransfer, Google Drive, Dropbox public links -> files
    site-contacts.mjs      company site -> published emails, WhatsApp, phones, LinkedIn, with source pages
    mx.mjs                 does this domain take mail?
    linkedin.mjs           read-only company / people / profile lookups in your signed-in Chrome, capped
    report.mjs             checks the result against the rules, prints the contact card
```

## Rules it keeps
- **Published contacts only.** Every contact links to the page that shows it. No `first.last@` guessing, no SMTP mailbox
  probing, no breached or bought data.
- **Evidence before identity.** A company or person is named only with clues that tie them to the job; two independent
  clues for "high". `report.mjs` refuses results that break this.
- **Read-only.** Finding never contacts anyone. LinkedIn is read slowly (6-14 s a page, 20 pages a day by default) and
  stops at any security check.
- **Upwork's terms.** Don't use what you find to take an Upwork client's payments off Upwork. See
  [rules.md](skills/upwork-client-finder/references/rules.md).

## FAQ
**Does it need an Upwork account?** The Upwork MCP connector needs one and gives the richest data. Without it, paste the
job page text.

**Will it always find an email?** No. Some clients leave no trace; the skill then says "none" and lists what it tried,
plus their LinkedIn if found. In our use it finds a published contact for a large share of company clients.

**Is it legal?** It reads public pages and files the client shared with applicants. How you use the result is on you:
follow Upwork's terms and the anti-spam and privacy laws where you and they are (CAN-SPAM, GDPR/PECR, CASL).

**Can it get me banned on LinkedIn?** It only reads, with long pauses and a daily cap, in your own browser. Keep the cap
low.

## Contributing
New clue sources and extraction fixes are welcome: [CONTRIBUTING.md](CONTRIBUTING.md). Use made-up examples, never a real
client's details.

## License
MIT

[![Star History Chart](https://api.star-history.com/svg?repos=Mahad-007/upwork-client-finder&type=Date)](https://star-history.com/#Mahad-007/upwork-client-finder&Date)
