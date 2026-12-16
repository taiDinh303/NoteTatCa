# Prompt tiếp tục NoteTatCa

> 2026-12-16 | Hướng dẫn tiếp quản theo nhiệm vụ người dùng mới giao.

```text
Workspace và Git root D:\My Projects\NoteTatCa; backend ở ntc_aspnet/, frontend ở ntc_react/.
Đọc root AGENTS.md, docs/AGENTS.md, docs/00-README,
PROJECT-STATUS, CURRENT-PRIORITIES, BACKEND-IMPLEMENTATION, 15-api-contract, 06-testing và worklog mới nhất.
Backend .NET8 đã triển khai legacy adapters + /api/v1, owner/self/admin scope,
rich JSON, autosave/version, reminders/inbox/SMTP lease, refresh/session,
SQL additive migration và PostgreSQL baseline. Kiểm source/status lại trước sửa.
Đừng coi snapshot docs-only 2026-10-16 làm hiện trạng mới; dùng PROJECT-STATUS + worklog.

NTC.VIEW đã gỡ theo DEC-020; không tạo lại. React TS/Vite hiện ở ntc_react; đọc FRONTEND-IMPLEMENTATION, UI mặc định Anh + Việt/Trung/Nhật (DEC-024).
Supabase chỉ PostgreSQL; Identity .NET; API Render; React Vercel.
Giữ account/hash/ID/note/audit; không apply/migrate/reset database thật tự động.
Note private; admin không đọc content; untitled và duplicate label hợp lệ.
Text100k/title150/tag50/rich1MiB/20tag/5active reminder mỗi note.
Editor rich/checklist/Markdown shortcuts/màu/emoji, autosave (DEC-018).
Trash30ngày; reminder timezone user Việt Nam, catch-up1lần gần nhất/24h,
month clamp giữ anchor, restore tương lai. Worker mặc định tắt.

Docs duy nhất ở root docs/ (D:\My Projects\NoteTatCa\docs); không tạo lại ntc_aspnet/docs hoặc nested .git.
.config/.github/scripts/Dockerfile/render.yaml/AGENTS/README ở root.
Chạy lệnh từ root, dùng ntc_aspnet/ prefix cho .NET project/solution; ntc_react/ cho frontend.
Hai workflow GitHub Actions (backend.yml + frontend.yml) chạy thật mỗi push; không automatic deploy (render.yaml off).
Bảo toàn appsettings local pre-existing; không stage secret; giữ root đã chọn.
Hỏi yes/no hoặc ABCD chỉ cho nghiệp vụ còn mở cần cho việc được giao.
Tiếp tục hoàn thành công việc đã giao, chạy focused checks, ghi evidence thực tế vào worklog.
Không tuyên bố PostgreSQL/cloud/Docker/Google/SMTP/browser đã pass nếu chưa chạy.
```
