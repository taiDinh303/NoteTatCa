# Quick Reference (agent / developer)

> Read this file at the START of a session. It replaces 20+ grep/searches.

## Test filters (run ONE feature)

```powershell
# Backend: specific test class
D:\dotnet\dotnet.exe test ntc_aspnet\NTC.Tests\NTC.Tests.csproj -c Release --filter HiddenNotesTests

# Frontend: specific file
cd ntc_react && npm test -- -t 'label'

# Frontend: e2e only
npm test:e2e

# Full frontend test (fast)
npm test
```

## Build & deploy

```powershell
# Frontend build (catches TS errors + CSP)
cd ntc_react && npm run build

# Backend build
D:\dotnet\dotnet.exe build ntc_aspnet\NTC.API\NTC.API.csproj -c Release

# Push (triggers Northflank CI + Vercel)
git push origin main
```

## QUY TRÌNH BẮT BUỘC trước mọi push (tránh CI/Vercel fail lặp)

`npm run build` = `tsc -b && vite build`. **tsc fail → build fail → Vercel + GitHub
verify (push) fail.** Vite build riêng có thể vẫn xanh (esbuild strip type) — KHÔNG
được coi là đủ. Chạy đủ 4 bước, tất cả phải xanh mới được push:

```powershell
cd ntc_react
npx tsc -b --pretty false            # 1. typecheck (bắt buộc)
npx eslint <các file đã sửa>          # 2. lint (0 error)
npm run build                        # 3. build (tsc + vite)
npm test                             # 4. full test suite
```

Nếu CI/Vercel fail SAU khi push: mở `.github/workflows/frontend.yml` đọc step fail →
fix root cause → commit fix → lặp lại 4 bước. Không đổi cách làm, không thêm task mới.

## Lộ trình tính năng (đọc file chuyên sâu trước khi "tiếp tục")

| Tính năng | File lộ trình | Trạng thái |
|-----------|---------------|------------|
| Chat assistant (FAB + rule engine + LLM) | `docs/CHAT-ASSISTANT-ROADMAP.md` | Phase 1 xong; Phase 2 (backend+AI) chưa bắt đầu |

## Hot files (change often / large)

| File | Lines | Note |
|------|-------|------|
| `ntc_react/src/styles.css` | ~6000 | Global styles; media queries at bottom |
| `ntc_react/src/features/editor/NoteEditor.tsx` | ~1000 | Editor + view mode; read with `analyze` tool, NOT `read` |
| `ntc_react/src/shared/messages.ts` | ~3000 | i18n dictionary EN/VI/ZH/JP; add keys here |
| `ntc_aspnet/NTC.API/Program.cs` | ~80 | DI + health endpoints |
| `ntc_react/src/app/ShellControls.tsx` | ~200 | Account menu + session |
| `ntc_react/src/features/settings/ProfileMedia.tsx` | ~300 | AvatarPicker + AvatarCropDialog |

## Northflank CI (auto-deploys from main)

- URL: https://p01--taidinh303--kzq8l7845fxq.code.run
- Build: Dockerfile at repo root (~3-5 min)
- Health: GET /health/ready
- Status: app.northflank.com → team → services → taIdinh303

## Vercel (frontend)

- URL: https://note-tat-ca.vercel.app
- Env: `VITE_API_BASE_URL` → Northflank URL
- Re-deploy: push to main OR Vercel dashboard → 'Deploy'

## Render (backup, not primary)

- URL: https://notetatca.onrender.com
- Sleeps 15 min; do NOT rely on it

## Supabase (PostgreSQL)

- Project: nxqupzwqawujtgeuvvcj
- Pooler: aws-0-ap-northeast-1.pooler.supabase.com
- Service key: in Northflank env `SUPABASE__SERVICE_KEY`

## Agent tooling tips

- For files > 500 lines: use `analyze` (tree-sitter) or `shell node -e "..."` with line ranges. The `read` tool ignores `offset`/`line` and returns file start.
- `findstr /s` in cmd exits 1 when no match (NOT an error).
- Use `node -e` for reading specific line ranges:
  ```
  node -e "const l=require('fs').readFileSync('FILE','utf8').split('\n');for(let i=A;i<=B;i++)if(l[i]!==undefined)console.log((i+1)+': '+l[i]);"
  ```
