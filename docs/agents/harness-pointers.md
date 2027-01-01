## Harness Pack v3 pointers (WhoSia/dispatch-hub)
Shared operating rules live in `WhoSia/dispatch-hub` `rules/` (pins in `rules/HARNESS_INDEX.json`; Harness Pack v3 = `f3f3179`):
- `GIT_BRANCH_POLICY_V1.json` — small split commits directly to the default branch (`main`); exceptions only: explicit owner PR request, `@claude` bot branch, `.github/workflows/` scope block; never force-push.
- `GITHUB_IDENTITY_WHOSIA_V1.json` — author = committer = `WhoSia <71053804+WhoSia@users.noreply.github.com>`, zero AI trailers; cross-repo Actions pushes use `DISPATCH_TARGET_PAT`, never `claude[bot]` `GH_TOKEN`.
- `WINDOWS_BAT_PS1_HYGIENE_V1.json` — `.bat` = CRLF + UTF-8 no BOM + `chcp 65001 >nul`; `.ps1` = CRLF + UTF-8 BOM; server paths `C:\Users\<USER>` / `C:\KSGT_SERVER`; Drive landing folder `내 PC → INPUT` allowlist only.
- `DRIVE_FIRST_STORAGE_V1.json#DF9` — skip duplicating a Notion-canonical output into `피클 라이브러리`.
