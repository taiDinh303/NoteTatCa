# 19 — CI/CD

> 2026-12-16 | CURRENT: 3 workflow GitHub Actions; không automatic deploy. 2 workflow verify (backend + frontend, chạy mỗi push) + 1 keep-alive cron giữ Render free tier không ngủ.

Ba workflow tại root `.github/workflows/`. Hai workflow verify dùng quyền contents:read, actions pin commit SHA, runner Ubuntu, trigger push/PR + workflow_dispatch. Workflow thứ ba là cron (không phải verify).

## render-keepalive.yml — giữ Render free tier không sleep (cron, không phải verify)

Trigger: `schedule` cron `*/5 * * * *` (mỗi 5 phút — GitHub Action tối thiểu 5p) + `workflow_dispatch`. Một job `ping` chạy `curl -o /dev/null -w '%{http_code}' https://notetatca.onrender.com/health/live`.
Mục đích: Render **spin-down free web service sau 15 phút không có inbound traffic**, nên ping `/health/live` (AllowAnonymous, **không chạm DB** — khác `/health/ready`) mỗi 5p để giữ service thức.
Lưu ý vận hành:
- Đây là **workaround cộng đồng, không phải tính năng Render hỗ trợ**; không **đảm bảo** free service không bao giờ ngủ (Render có thể restart/suspend service free bất cứ lúc nào). Nếu Render đổi policy, cần chuyển API khỏi free tier (xem [07](07-deploy-overview.md), [11](11-setup-cloud.md)).
- `continue-on-error: true`: service ngủ/lỗi không fail workflow; chỉ ghi warning log.
- ~2.9M request nhẹ/tháng, không phải attack/abuse; 0 chi phí (cron Actions public repo miễn phí).

## backend.yml — NoteTatCa backend verification (1 check "verify")

## backend.yml — NoteTatCa backend verification (1 check "verify")

Trigger: `ntc_aspnet/**`, `docs/**`, `scripts/**`, `Dockerfile`, `render.yaml`, `deploy/**`, `.dockerignore`, `.config/**`, workflow file.
Pipeline: setup dotnet 8 → `dotnet tool restore` → `restore ntc_aspnet/NTC.Backend.slnf -warnaserror` → `build Release -warnaserror` → `dotnet test NTC.Tests -c Release` (xUnit, TRX; PostgreSQL 17 service container loopback, tự tạo/drop DB; SQL LocalDB skip trên Linux) → `python3 scripts/verify_docs.py` (kiểm H1/placeholder/JSON link trong docs) → `Test-CloudEnvironmentExport.ps1` + `Test-ProductionConfiguration.ps1` (cấu hình tổng hợp, không chạm DB thật) → `docker build` → upload `TestResults/` dù fail.
Lưu ý: bước xUnit là cổng chặn — nếu có test integration fail (ví dụ optimistic version của hidden-note), cả check fail dù Docker/docs pass.

## frontend.yml — NoteTatCa frontend verification (1 check "verify")

Trigger: `ntc_react/**`, `ntc_aspnet/**`, `tools/FrontendFixture/**`, workflow file.
Một job duy nhất (đã bỏ matrix 4-shard cũ): setup node 24 + dotnet 8 (fixture .NET) → `npm ci` → `typecheck` → `lint --max-warnings 0` → `npm test` (Vitest toàn bộ) → `build` → `playwright install chromium` → `npm run test:e2e` (serial `workers:1` vì dùng chung 1 fixture .NET/SQLite; không shard). Timeout 60 phút. Upload `playwright-report/`, `test-results/`, `artifacts/frontend/` dù fail.
Lịch sử: trước 2026-12-16 dùng matrix `shard: [1,2,3,4]` tạo 4 check song song (mỗi shard chạy toàn bộ unit test + 1/4 e2e) → flaky `presetAnchors` (100 webp + SHA-256, ~5s > default 5000ms) khiến cả 4 fail cùng bước `npm test`. Đã gộp về 1 job + tăng timeout test lên 30s.

## Giới hạn và vận hành

- Không automatic deploy: `render.yaml` `autoDeployTrigger: off`; operator review release/migration rồi mới chọn deploy.
- Vercel deploy riêng (check "Vercel - Deployment has completed") độc lập với 2 workflow trên.
- Khi sửa API contract: export Swagger → `scripts/update_api_inventory.py` → cập nhật root docs duy nhất → check diff; `verify_docs.py` sẽ chặn commit nếu docs có link hỏng/template chưa resolve.
- Không chạy migration phá dữ liệu trong PR workflow; fixture dùng DB tổng hợp loopback.
- Chạy local đã có evidence ở [06](06-testing.md) và [worklog](worklog.md); CI xanh là cổng xác nhận cuối trước khi coi pipeline ổn định.

## Sau khi chuyển Git root

Workflow trigger dùng prefix `ntc_aspnet/` cho project .NET, chạy từ root NTC. `dotnet tool restore` đọc `.config/dotnet-tools.json` ở root; artifacts/TestResults dùng đường dẫn root. `Dockerfile` build `ntc_aspnet/NTC.API` (context root); `.dockerignore` loại `ntc_aspnet/NTC.Tests`, frontend, nested artifacts/config local. `render.yaml` giữ Docker context root. Frontend fixture `tools/FrontendFixture` build bằng dotnet tại CI (không cần docker).
