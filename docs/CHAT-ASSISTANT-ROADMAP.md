# Lộ trình Chat Assistant + Quy trình làm việc — 2026-12-25

> Nguồn: yêu cầu chủ sở hữu ngày 2026-12-25. File này là **nguồn duy nhất** cho lộ
> trình chat assistant. Mọi session sau phải đọc file này trước khi làm tiếp, và chỉ
> thay đổi thứ tự khi có sự đồng ý rõ của chủ sở hữu.

## 1. Nguyên tắc làm việc (bắt buộc mọi session)

1. **Đọc tự định hướng đúng thứ tự**: `docs/worklog.md` (mục mới nhất) → `docs/PROJECT-STATUS.md` → `docs/00-README.md` → `docs/QUICK-REF.md` → file chuyên sâu vùng đang chạm → **file này**.
2. **Trình tự cố định cho mọi task code**:
   1. Read docs (theo bước 1) + ghi worklog "đã đọc".
   2. Chốt phạm vi + tiêu chí chấp nhận với chủ sở hữu nếu chưa rõ.
   3. Code **tối thiểu diff**, không refactor code không liên quan.
   4. **Luôn chạy đủ 4 bước trước khi push**: `npx tsc -b --pretty false` (typecheck), `npx eslint <files-sửa>` (lint), `npm run build` (tsc + vite), `npm test` (full suite).
   5. Ghi worklog: thay đổi, evidence (số test, build time), commit hash, giới hạn.
   6. Push → **verify remote branch** (`git log --oneline -1` sau push).
   7. Nếu CI/Vercel fail sau push: **không tạo task mới, không đổi cách làm** — mở workflow `.github/workflows/frontend.yml` để đọc step fail, fix root cause, commit fix, lặp lại bước 4.
3. **Không tự đổi lộ trình / không tự thêm tính năng ngoài phạm vi đã chốt.** Muốn thay đổi → hỏi chủ sở hữu, ghi Q-id vào worklog.
4. **Không tự deploy / migrate DB thật / sửa config local**. Code task chỉ đến push + CI.

## 2. Hiện trạng (cập nhật 2026-12-25)

| Hạng mục | Trạng thái | Commit |
| --- | --- | --- |
| Chat Assistant Phase 1 (UI + rule engine local) | **Hoàn thiện local, đã push, CI xanh sau fix** | `a95d402` + fix `9512a4b` |
| Vercel deploy frontend (note-tat-ca.vercel.app) | **Đang fail build** (commit a95d402 chưa fix) → fix `9512a4b` đã push, chờ Vercel rebuild | `9512a4b` |
| GitHub `frontend verify (push)` | **Đang fail** cùng root cause → fix `9512a4b` đã push, chờ CI rerun | `9512a4b` |
| Root cause đã xử lý (2 lỗi type) | `React.CSSProperties` không import React trong `ChatAssistant.tsx` + duplicate `"Close"` key trong `messages.ts` | `9512a4b` |
| Settings nav icons (lucide + align) | Đã merge, CSS fix align trong `9512a4b` | `fb2d31b` + `9512a4b` |

### Root cause Vercel + CI fail (ghi nhớ để không lặp lại)

`npm run build` = `tsc -b && vite build`. **Nếu tsc fail, vite không chạy, build fail.**
`vite build` đơn (không tsc) có thể vẫn pass vì esbuild strip type — vì vậy **luôn chạy
`npx tsc -b` riêng trước khi push**, không chỉ vite build.

## 3. Chat Assistant — Lộ trình 3 phase (không đổi thứ tự)

### Phase 1 — UI + rule engine local ✅ HOÀN TẤT (2026-12-25)
- `ntc_react/src/features/chat/ChatAssistant.tsx` (FAB 56px PC / 52px mobile, mặt = mascot user)
- `ntc_react/src/features/chat/helpAnswers.ts` (15 rule keyword EN/VI → 4 ngôn ngữ)
- `ntc_react/src/features/chat/ChatAssistant.css` (responsive, dark/light, backdrop mobile)
- `ntc_react/src/features/chat/helpAnswers.test.ts` (5 test)
- `AppShell.tsx`: mount `<ChatAssistant />`
- `messages.ts`: i18n keys (NoteTatCa assistant, Open…, Ask about…, Send)
- **Yêu cầu chưa hoàn tất của chủ sở hữu**: icon settings nav "quá sát chữ + nằm cao hơn chữ" → **đã fix trong `9512a4b`** (CSS `display:inline-flex; align-items:center; gap:6px; svg{align-self:center;flex-shrink:0}`), chờ chủ sở hữu xác nhận.

### Phase 2 — Backend + AI (LLM fallback) — CHƯA BẮT ĐẦU
1. **Backend endpoint** `POST /api/v1/chat` (Northflank):
   - Input: `{ question: string, language: "en"|"vi"|"zh"|"ja" }`
   - Logic: rule engine (import từ Phase 1) match → trả về cố định; không match → gọi LLM
   - Bảo mật: **không đưa nội dung note user vào LLM**, chỉ log `questionHash + ruleId + lang + timestamp` (bảng mới `ChatQueries`), ownership per-user, admin không đọc nội dung question của user khác.
   - Rate-limit: 10 câu/phút + 50 câu/ngày/user (DB), trả 429.
2. **LLM**: Vercel AI Gateway + `anthropic/claude-haiku-4-5` (hoặc `google/gemini-2.5-flash`), gọi qua `@ai-sdk/openai-compatible`. System prompt ngắn, 4 ngôn ngữ, chỉ trả về câu trả lời về tính năng NoteTatCa (không hallucinate tính năng chưa có).
3. **Cost guard**: AI Gateway budget $20/tháng, auto-disable.
4. **Migration SQL Server + PostgreSQL** (additive, không sửa history) cho bảng `ChatQueries`.
5. **Test**: unit test rule engine (tái sử dụng test Phase 1), HTTP integration test `/api/v1/chat`, E2E Playwright chat panel (PC + mobile).

### Phase 3 — Observability + UX polish — CHƯA BẮT ĐẦU
- Admin dashboard xem `questionHash + ruleId` count (không nội dung), theo dõi rate-limit.
- Quick-suggestions học từ tần suất (gợi ý thông minh hơn 4 chip cố định).
- A/B: mascot vs. icon thông thường trong FAB.

## 4. Checklist "session sau bắt đầu từ đâu"

Khi session mới mở, nếu chủ sở hữu nói "tiếp tục" hoặc "làm tiếp chat assistant":
- [ ] Đọc worklog + PROJECT-STATUS + file này
- [ ] Kiểm tra `git log --oneline -5` xem commit mới nhất (nên là `9512a4b` hoặc mới hơn)
- [ ] Chạy `npx tsc -b --pretty false` để verify typecheck xanh
- [ ] Vào GitHub Actions xem `frontend.yml` có pass ở commit mới nhất chưa
- [ ] Nếu chủ sở hữu chưa confirm CSS icon settings → chờ confirm trước khi tiến Phase 2
- [ ] Bắt đầu Phase 2 theo thứ tự: backend endpoint → migration → test → push → verify CI

## 5. Không làm (vượt phạm vi)

- Không tự chọn model LLM khác (claude-haiku-4-5 đã chốt, đổi phải hỏi)
- Không thêm rate-limit / budget khác giá trị đã chốt (10/phút, 50/ngày, $20)
- Không để LLM đọc nội dung note (privacy boundary, Q-030)
- Không sửa `helpAnswers.ts` để thêm rule khi chưa có chủ sở hữu xác nhận câu trả lời
