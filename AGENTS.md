# Agent guide

For agents installing or working on [upwork-client-finder](https://github.com/Mahad-007/upwork-client-finder).

## Installing for a user
The skill is the folder `skills/upwork-client-finder/` (a standard `SKILL.md` skill with `scripts/` and `references/`).
Copy that folder, not the repo root, into the user's skills directory:

| Agent | User-level folder |
|---|---|
| Claude Code | `~/.claude/skills/` |
| Codex | `~/.codex/skills/` |
| Cursor | `~/.cursor/skills/` |
| Gemini CLI | `~/.gemini/skills/` |
| Other Agent Skills runtimes | `~/.agents/skills/` or their documented folder |

Needs Node 22+. Optional: the Upwork MCP connector (full job data), `pdftotext` (PDF attachments), and a Chrome started
with `--remote-debugging-port=9222` and signed in to LinkedIn (for `linkedin.mjs`).

## Working on the repo
- Canonical skill: `skills/upwork-client-finder/SKILL.md`, `references/`, `scripts/`.
- `PROMPT.md` is the method as one paste-in prompt; keep it in sync.
- Run `npm test` before proposing changes. Read `CONTRIBUTING.md` and `references/rules.md`.
