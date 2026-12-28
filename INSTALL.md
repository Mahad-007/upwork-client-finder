# Install

## Any agent, one command
```bash
npx skills add Mahad-007/upwork-client-finder
```
Uses the open [`skills`](https://github.com/vercel-labs/skills) CLI. It asks which agents to install for.

## Claude Code plugin
```
/plugin marketplace add Mahad-007/upwork-client-finder
/plugin install upwork-client-finder@upwork-client-finder
```

## Ask your agent to do it
```text
Install the upwork-client-finder skill from https://github.com/Mahad-007/upwork-client-finder. Follow the repo's AGENTS.md.
```

## By hand
```bash
git clone https://github.com/Mahad-007/upwork-client-finder /tmp/ucf
cp -r /tmp/ucf/skills/upwork-client-finder ~/.claude/skills/   # or ~/.codex/skills, ~/.cursor/skills, ~/.gemini/skills
```

## Optional extras
- **Upwork MCP connector** (claude.ai connectors, or Upwork's MCP server): gives the full job record, attachments,
  reviews and the client's other jobs. Without it, paste the job page text.
- **LinkedIn lookups:** start Chrome with `--remote-debugging-port=9222`, sign in to LinkedIn by hand, then the skill can
  read company and profile pages (read-only, 20 pages a day by default: `UCF_LINKEDIN_CAP`).
- **PDF text:** `sudo apt install poppler-utils` (or `brew install poppler`).

## ChatGPT, Gemini, Claude.ai (no agent)
Copy [`PROMPT.md`](PROMPT.md) into a chat with web browsing; paste the job page with it.
