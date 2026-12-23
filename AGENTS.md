# NoteTatCa repository working agreement

The human user's current instruction takes precedence.

**Auto-orientation (no reminder needed):** this AGENTS.md is loaded at session
start. On every new session and before any code/docs change, read in order:
1. `docs/worklog.md` — latest entry (what just happened, what's open)
2. `docs/PROJECT-STATUS.md` — current state + open items
3. `docs/00-README.md`, `docs/01-plan.md`, `docs/CURRENT-PRIORITIES.md`
4. `docs/QUICK-REF.md` — test filters, hot files, deploy URLs, agent tooling tips
4. the deep doc(s) for the area being touched (e.g. `15-api-contract`,
   `06-testing`, `BACKEND-IMPLEMENTATION`, `19-cicd`).
Do NOT re-derive project state from code alone; docs are the source of
confirmed decisions. Record the read + any doc updates in the worklog entry.

- Repository root is the directory containing this AGENTS.md (currently D:\My Projects\NoteTatCa). Backend projects and solutions live in
  ntc_aspnet/. docs/ at the repository root is the only maintained documentation.
  Repository scripts, .github/, .config/, Dockerfile and render.yaml live here.

- Preserve .NET 8/Identity, private per-user notes and all confirmed decisions.
- Legacy Razor NTC.VIEW was removed at the owner's request on 2026-10-21; do not recreate it. Frontend lives in ntc_react/. Do not migrate live data or deploy from a code task.
- Keep Core independent of HTTP/EF, contracts independent of persistence implementation;
  business services use ICurrentUser, TimeProvider and repository/unit-of-work interfaces.
- Use BaseService/BaseApiController for shared behavior, explicit services for features;
  do not introduce an empty generic CRUD framework.
- Enforce ownership for all note/tag/reminder/notification paths. Admin access never
  grants access to another user's note content. Keep legacy routes with secure adapters.
- Preserve historical migrations; new provider histories and data transfer need review.
  Never test against the owner's connection string or send real email from tests.
- Keep credentials outside Git. Preserve pre-existing appsettings local changes.
- Run focused regression/HTTP tests, build Release and record actual evidence/limits.
- Before completing a code/docs task or committing it, update docs/worklog.md
  with the outcome, actual validation and remaining work. For publication, record
  the commit scope and verify the remote branch after pushing.
- The owner authorizes pushing completed React changes, including related tests/docs,
  to main after appropriate validation without asking again. Keep local configuration
  outside commits, record the publication scope and verify the remote branch.
- Do not recreate ntc_aspnet/docs or a nested Git repository. Use root docs/ directly.
- Run build/test/tool commands from the root using ntc_aspnet/ project paths.
  Preserve Git history, working changes and local configuration when reorganizing files.

- Configuration changes follow docs/CONFIGURATION-STANDARD.md and deploy/project.json. Keep safe Production JSON separate from local secrets; maintain configuration checks and update worklog with actual verification.
- Agent tooling: for files > 500 lines prefer `analyze` (tree-sitter) or shell `node -e` with explicit line ranges; the `read` tool returns the file start even when a line offset is given. `findstr` in cmd exits 1 on no-match — that is not an error. See docs/QUICK-REF.md.
