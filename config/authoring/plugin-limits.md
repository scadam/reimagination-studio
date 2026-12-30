# Cowork plugin limits (enforced by check_skill)

| Rule | Limit |
|---|---|
| SKILL.md size | at most 20,000 characters for the whole file, front matter included (upload refuses more); aim for 15,000–18,000 |
| Front matter | `name` (1–64, kebab-case, equal to the folder name), `description` (1–1,024 characters); optional `license`, `metadata` |
| Companion files | at most 19 files besides SKILL.md (Cowork silently drops files beyond 20); `dev/` is outside the skill and does not count |
| File types | text formats (`.md`, `.json`, `.yaml`, `.csv`, `.txt`, `.html`, `.py`, `.mjs`, `.xml`, `.svg`) and Office/PDF/images; **no `.css` or `.js` files** (put CSS and JS inside the HTML) |
| File names | relative paths, letters, digits, `-`, `_`, `.`, spaces; no hidden files, no `..` |
| Size | 5 MB per companion, 10 MB per skill |
| Links | every companion is referenced from SKILL.md with when to read it; references are one level deep |
| Plugin | up to 20 skills and 10 connectors; connectors are remote MCP servers over HTTPS (Streamable HTTP) |
