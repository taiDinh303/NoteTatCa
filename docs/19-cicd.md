# 19 — CI/CD

> 2026-12-16 | CURRENT: 2 workflow GitHub Actions chạy thật trên mỗi push; không automatic deploy.

Hai workflow tại root `.github/workflows/`, quyền contents:read, actions pin commit SHA, runner Ubuntu, trigger push/PR + workflow_dispatch.

## Render free tier: API ngủ 15p — xử lý không cần ping cron (2026-12-16)

Render **spin-down free web service sau 15 phút không có inbound traffic**; lần request sau trả giá ~1 phút platform wake. Đã thử `render-keepalive.yml` (cron ping mỗi 5p) rồi **gỡ** vì chủ sở hữu OK với việc ngủ; thay bằng 2 mechanism nhẹ, không vi phạm ToS:

1. **Frontend pre-wake** — `ntc_react/src/app/renderWake.ts` + `main.tsx` + `connection.ts` (`pingHealth`): khi load app và mỗi lần tab trở về visible/focus, gửi 1 `GET /health/live` fire-and-forget. Render bắt đầu resume **ngay khi user quay lại tab**, overlap với thời gian user dùng app thay vì chặn request thật. Không có periodic timer → API được ngủ khi bỏ đi.
2. **Backend boot pre-warm** — `NTC.API/Program.cs`: trước `app.Run()`, mở 1 pooled DB connection (`Database.CanConnectAsync()`) để request đầu tiên sau wake không trả phí TCP/TLS + EF pool init. Lỗi DB tạm thời chỉ log, không chặn boot.

Kết quả: user đang hoạt động → API gần như không ngủ (mỗi action là inbound traffic); bỏ đi >15p → ngủ thoải mái; quay về → wake đã bắt đầu từ khi tab visible. Lưu ý: Render free tier vẫn có thể suspend service bất cứ lúc nào — nếu thường xuyên, pivot sang Oracle A1 ([11](11-setup-cloud.md)).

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
