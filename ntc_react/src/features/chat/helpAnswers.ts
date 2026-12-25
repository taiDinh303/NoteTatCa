import { t as tr, useLanguage, type Language } from "../../shared/i18n";

/*
 * Rule-based answer engine for the in-app assistant.
 * 100% local, immediate, zero cost. Every rule is a set of keyword
 * regexes (English + Vietnamese) that resolve to a canned answer
 * covering an EXISTING feature of NoteTatCa.
 *
 * When a rule matches, we return the answer in the user's current
 * language. When nothing matches, `fallback` suggests opening the
 * Help & feedback page. In a later phase, non-matching questions
 * are forwarded to a Vercel AI Gateway LLM call.
 */

export type ChatQuestion = string;
export type ChatAnswer = {
  kind: "rule" | "fallback" | "welcome";
  ruleId?: string;
  text: string;
  /** Optional deep link to a settings / help screen. */
  link?: { to: string; label: string };
};

type Rule = {
  id: string;
  keywords: RegExp;
  answer: (language: Language) => string;
  link?: { to: string; label: string };
};

const rules: Rule[] = [
  {
    id: "add-label-to-multiple-notes",
    keywords:
      /(label|tags?|danh\s+hiệu|nhãn)(.*)(note|ghi\s+chú|mấy|nhiều|multiple|batch|bulk|chọn|select)/i,
    answer: (lang) =>
      lang === "en"
        ? "Select several notes at once: press Ctrl/⌘ + A on the notes page, or double-click a label in the sidebar to start a bulk selection. Then open “Manage labels” from the sidebar heading and assign or remove a label on every selected note in one go."
        : lang === "vi"
          ? "Chọn nhiều note cùng lúc: vào trang notes, bấm Ctrl/⌘ + A (hoặc double-click một label trong sidebar để bắt đầu chọn theo label). Sau đó mở “Quản lý nhãn” từ heading trong sidebar và gán/xoá nhãn cho tất cả note đã chọn một lần."
          : lang === "zh"
            ? "批量选择笔记：在笔记页按 Ctrl/⌘+A（或双击侧栏中的某个标签开始按标签选择）。然后从侧栏标题打开“管理标签”，一次为所有选中的笔记添加/移除标签。"
            : lang === "ja"
              ? "複数ノートを一度に選択：ノート画面で Ctrl/⌘+A を押すか、サイドバーのラベルをダブルクリックしてラベル単位で選択を開始します。「ラベル管理」から選択した全ノートのラベルを一括で追加・削除できます。"
        : tr("Select multiple notes at once (Ctrl/⌘+A on the notes page, or double-click a label in the sidebar to start a bulk selection). Then open Manage labels from the sidebar and assign/remove the label on all selected notes in one action."),
  },
  {
    id: "create-note",
    keywords: /(create|add|new|tạo|mới|viết|viết|make)\s*(a\s+)?note/i,
    answer: (lang) =>
      lang === "vi"
        ? "Bấm nút “+” ở góc trên của lưới note (hoặc phím tắt N) để tạo note mới. Đặt tiêu đề, viết nội dung, sau đó kéo vào label bất kỳ. Note mới tự động lưu vào thư mục “All notes”."
        : lang === "zh"
          ? "点击 note 网格顶部的 “+”（或按快捷键 N）新建 note。填写标题和内容，再拖到任意标签即可。新 note 自动归入“全部 note”。"
          : lang === "ja"
            ? "note グリッド上部の “+” ボタン（またはショートカット N）で新しいノートを作成します。タイトルと本文を入れてからラベルにドラッグ。新しいノートを“すべてのノート”に自動保存されます。"
            : "Tap the “+” button at the top of the notes grid (or press N) to create a new note. Fill in the title and body, then drop it onto any label. New notes are saved under “All notes” automatically."
  },
  {
    id: "set-reminder",
    keywords: /(reminder|deadline|đắc|đến\s+giờ|thông\s+báo|nhắc|notify|remind)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Mở một note → nhấn icon đồng hồ (Remind me) ở footer → chọn “Tự chọn thời gian” hoặc “Ngày mai / Chủ nhật” → xác nhận. Note có reminder sẽ tự động xuất hiện trong tab “Reminders” ở sidebar."
        : lang === "zh"
          ? "打开一条 note → 点击 footer 里的时钟图标（Remind me）→ 选择“自定义时间”或“明天/周日”→ 确认。带提醒的 note 会自动出现在侧栏的“Reminders”标签页里。"
          : lang === "ja"
            ? "ノートを開いて → フッターの⏰（Remind me）をタップ → 「カスタム」「明日」「日曜」などから選び → 確定。リマインダー付きノートのリストはサイドバーの“Reminders”タブに自動表示されます。"
            : "Open a note → tap the clock icon in the footer (“Remind me”) → pick a custom time or a preset (“Tomorrow”, “Sunday”) → confirm. Reminders show up automatically in the “Reminders” tab in the sidebar."
  },
  {
    id: "search",
    keywords: /(search|tìm|tìm\s+lưu|find|tra\s+cúu)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Dùng thanh tìm kiếm ở giữa topbar (phím tắt Ctrl/⌘+K). Tìm theo tiêu đề, nội dung, tag. Kết quả hiện trực tiếp trên trang “All notes”."
        : lang === "zh"
          ? "使用顶部中间的搜索框（快捷键 Ctrl/⌘+K）。可搜索标题、正文、标签。结果直接显示在“All notes”页上。"
          : lang === "ja"
            ? "トップバー中央の検索ボックス（ショートカット Ctrl/⌘+K）を使います。タイトル・本文・タグを検索でき、結果は“すべてのノート”ページに表示されます。"
            : "Use the search bar in the middle of the top bar (shortcut Ctrl/⌘+K). It matches titles, body and labels. Results render on the “All notes” page."
  },
  {
    id: "trash",
    keywords: /(trash|deleted|xoá|nạn|khôi\s+phục|restore|lọ\s+rác|thùng\s+rác)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Vào tab “Trash” (bin rác) ở sidebar. Note bị xoá sẽ ở đó. Bấm restore để đưa về, hoặc nhấn “Xoá vĩnh viễn” khi nào không cần nữa."
        : lang === "zh"
          ? "进入侧栏的“Trash”（垃圾桶）。已删的 note 都在这里。点 restore 恢复，或按“永久删除”彻底清理。"
          : lang === "ja"
            ? "サイドバーの“Trash”タブへ。削除したノートはここにあります。restore で戻すか、“完全に削除”で確定してください。"
            : "Open the “Trash” tab in the sidebar. Deleted notes live there. Restore them, or “Delete forever” when you’re sure."
  },
  {
    id: "hidden-vault",
    keywords: /(hidden|vault|bí\s+mật|kín|khoá|lock|an\s+toàn|secret)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Mở “Hidden notes” (kho bí mật) từ menu tài khoản ở góc phải. Kho được khoá bằng mật khẩu / vân tay. Note trong kho không xuất hiện trong thư mục “All notes”."
        : lang === "zh"
          ? "从右上角账户菜单打开“Hidden notes”（密库）。用密码或指纹解锁。密库里的 note 不会出现在“全部 note”里。"
          : lang === "ja"
            ? "右上のアカウントメニューから“Hidden notes”（秘密庫）を開きます。パスワードや指紋でロック解除できます。秘密庫のノートを“すべてのノート”には表示されません。"
            : "Open “Hidden notes” (vault) from the account menu in the top-right. It locks with a password / biometric. Notes inside never appear in “All notes”."
  },
  {
    id: "mascot",
    keywords: /(mascot|companion|thú\s+công|mascot|đồng\s+bà)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Vào Settings → Appearance → Mascot để chọn nhân vật / tạo ảnh mascot riêng / bật tắt. Hiện tại mascot chỉ hoạt động trên desktop (≥801px)."
        : lang === "zh"
          ? "进入 Settings → Appearance → Mascot：选择角色、生成专属 mascot、开或关。目前 mascot 仅在桌面端（≥801px）显示。"
          : lang === "ja"
            ? "Settings → Appearance → Mascot からキャラ・生成・オン/オフを切替。現在はデスクトップ（801px 以上）でのみ表示。"
            : "Go to Settings → Appearance → Mascot to pick a character, generate one, or toggle it. Right now mascots only show on desktop (≥801px)."
  },
  {
    id: "theme",
    keywords: /(theme|dark|light|nền\s+tối|sáng|đêm|day\s+mode|night)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Vào Settings → Appearance để đổi theme. Có 3 lựa chọn: Light / Dark / Tự động theo hệ thống. Hoặc dùng phím tắt ở topbar (icon ☀/☾)."
        : lang === "zh"
          ? "进入 Settings → Appearance 切换主题：亮色 / 暗色 / 跟随系统。或按顶部栏的☀/☾按钮。"
          : lang === "ja"
            ? "Settings → Appearance でテーマ変更：ライト / ダーク / システム追従。トップバーの☀/☾ボタンでも可。"
            : "Open Settings → Appearance to switch theme (Light / Dark / Match system). Or use the sun/moon button in the top bar."
  },
  {
    id: "zoom",
    keywords: /(zoom|thu\s+phóng|thiết\s+định\s+zoom|size|nhỏ\s+thêm|to\s+thêm)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Settings → Appearance → “Zoom notes”: kéo +/- (50%–150%) hoặc nhấn “Reset” để về 100%. Chỉ desktop."
        : lang === "zh"
          ? "Settings → Appearance → “Zoom notes”：用 +/- 在 50%–150% 间调整，或按“重置”回 100%。仅桌面端。"
          : lang === "ja"
            ? "Settings → Appearance → “Zoom notes”：+/−（50%–150%）で調整、“リセット”で 100% に戻す。デスクトップのみ。"
            : "Settings → Appearance → “Notes zoom”: use +/- (50%–150%) or “Reset” back to 100%. Desktop only."
  },
  {
    id: "language",
    keywords: /(language|ngôn\s+ngữ|tiếng\s+(việt|trung|nhật|english)|translate|đổi\s+tiếng)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Settings → Language để chọn 1 trong 4: English, Tiếng Việt, 中文, 日本語. Chọn xong toàn bộ giao diện đổi liền."
        : lang === "zh"
          ? "Settings → Language 选择 4 种语言之一：English / Tiếng Việt / 中文 / 日本語。切换后整个界面即时切换。"
          : lang === "ja"
            ? "Settings → Language で4言語（英語・ベトナム語・中国語・日本語）から選択。選択後、全画面が即座に切り替わります。"
            : "Open Settings → Language to pick from 4: English, Vietnamese, Chinese, Japanese. The whole UI switches instantly."
  },
  {
    id: "avatar",
    keywords: /(avatar|ảnh\s+đại\s+dien|đổi\s+ảnh|profile\s+picture)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Bấm avatar ở góc phải trên cùng → “Change avatar”. Chọn / cắt / thu phóng → lưu. Hoặc vào Settings → Profile."
        : lang === "zh"
          ? "点击右上角头像 → “Change avatar”：选择 / 裁剪 / 缩放 → 保存。或在 Settings → Profile 里改。"
          : lang === "ja"
            ? "右上のアバターをタップ → “Change avatar”。写真を選択 → トリミング → 保存。Settings → Profile でも変更できます。"
            : "Click the avatar in the top-right → “Change avatar”. Pick, crop, zoom, save. Or open Settings → Profile."
  },
  {
    id: "sessions",
    keywords: /(sessions|đăng\s+nhy|đăng\s+xuất|logout|login|đăng\s+vào)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Settings → Active sessions để xem máy nào đang đăng nhập. Bấm xoá để đăng xuất từ xa."
        : lang === "zh"
          ? "Settings → Active sessions 查看当前登录设备。点删除即可远程登出。"
          : lang === "ja"
            ? "Settings → Active sessions でログイン中の端末を確認。削除でリモートログアウト。"
            : "Open Settings → Active sessions to see your devices. Delete one to log it out remotely."
  },
  {
    id: "guest",
    keywords: /(guest|khách|khách\s+phòng|khách\s+sạn|anonym|anonym|anonym|anonym)/i,
    answer: (lang) =>
      lang === "vi"
        ? "NoteTatCa chạy chế độ Guest không cần đăng nhập, dữ liệu chỉ lưu trên máy này. Đăng nhập để đồng bộ lên cloud và dùng hidden notes / reminders."
        : lang === "zh"
          ? "NoteTatCa 有 Guest 模式，无需登录，数据只存本机。登录才能同步到云端、用密库和 reminders。"
          : lang === "ja"
            ? "NoteTatCa は Guest モード（ログイン不要）で動作し、データはローカルのみ。クラウド同期・密庫・リマインダーはログイン後。"
            : "NoteTatCa has a guest mode (no login) — data stays on this device. Sign in to sync to the cloud, use the vault, and set reminders."
  },
  {
    id: "export",
    keywords: /(export|xuất|import|nhập|backup|sao\s+lưu|share\s+note)/i,
    answer: (lang) =>
      lang === "vi"
        ? "Hiện chưa có tính năng xuất / nhập. Đây là tính năng sẽ làm trong tương lai gần (Q1/2027). Bạn có thể gửi feature request tại “Help & feedback”."
        : lang === "zh"
          ? "目前还没有导入 / 导出功能。Q1/2027 会做。请在“Help & feedback”提交建议。"
          : lang === "ja"
            ? "今はインポート / エクスポート機能はまだありません。Q1/2027 実装予定。“Help & feedback”から feature request をどうぞ。"
            : "Import/export isn't built yet — coming in the next quarter. Leave a feature request at Help & feedback."
  },
];

export function answerQuestion(question: ChatQuestion, lang: Language): ChatAnswer {
  const q = question.trim();
  if (!q) return { kind: "welcome", text: welcome(lang) };
  for (const rule of rules) {
    if (rule.keywords.test(q)) {
      return { kind: "rule", ruleId: rule.id, text: rule.answer(lang), link: rule.link };
    }
  }
  return {
    kind: "fallback",
    text:
      lang === "vi"
        ? "Xin lỗi, tôi chưa rõ câu đó. Bạn có thể thử mở “Help & feedback” (sidebar) và gõ lại ngắn hơn, ví dụ “tạo note”, “đặt reminder”, “đổi language”…"
        : lang === "zh"
          ? "抱歉，我没看懂。可以在侧栏的 “Help & feedback” 里问一个更短的问题，比如“新建 note”“设提醒”“换语言”。"
          : lang === "ja"
            ? "すみません、理解できませんでした。ショートカーソル（sidebar）の“Help & feedback”で、短い例（「ノート作成」「リマインダー設定」「言語変更」など）でもう一度どうぞ。"
            : "I'm not sure about that one. Try opening “Help & feedback” (sidebar) and asking more specifically — “create a note”, “set a reminder”, “switch language”…",
    link: { to: "/help", label: lang === "vi" ? "Mở Help" : lang === "zh" ? "打开帮助" : lang === "ja" ? "ヘルプを開く" : "Open Help" },
  };
}

export function welcome(lang: Language): string {
  switch (lang) {
    case "vi":
      return "Xin chào! Tôi là trợ lý của NoteTatCa. Bạn có thể hỏi: cách thêm label cho nhiều note, cách đặt reminder, hay cách đổi language.";
    case "zh":
      return "你好！我是 NoteTatCa 小助手。你可以问：如何给多个 note 加 label、如何设提醒、如何换语言。";
    case "ja":
      return "こんにちは！NoteTatCa のアシスタントです。複数ノートのラベル付け、リマインダー、言語変更について聞けます。";
    default:
      return "Hi! I'm the NoteTatCa helper. Ask me how to add labels to multiple notes, set a reminder, or switch language.";
  }
}

export function useChatAssistant() {
  const lang = useLanguage();
  return {
    lang,
    welcome: () => welcome(lang),
    answer: (q: string) => answerQuestion(q, lang),
    quickPrompts: quickPrompts(lang),
  };
}

function quickPrompts(lang: Language): { label: string; q: string }[] {
  const base = [
    "Add a label to multiple notes",
    "Create a new note",
    "Set a reminder",
    "Search my notes",
  ];
  if (lang === "vi")
    return [
      { label: "Thêm label cho nhiều note", q: "Thêm label cho nhiều note" },
      { label: "Tạo note mới", q: "Tạo note mới" },
      { label: "Đặt reminder", q: "Đặt reminder" },
      { label: "Tìm note", q: "Tìm note" },
    ];
  if (lang === "zh")
    return [
      { label: "给多个 note 加 label", q: "给多个 note 加 label" },
      { label: "新建 note", q: "新建 note" },
      { label: "设提醒", q: "设提醒" },
      { label: "搜索 note", q: "搜索 note" },
    ];
  if (lang === "ja")
    return [
      { label: "複数ノートにラベル", q: "複数ノートにラベル" },
      { label: "ノート作成", q: "ノート作成" },
      { label: "リマインダー設定", q: "リマインダー設定" },
      { label: "ノート検索", q: "ノート検索" },
    ];
  return base.map((q) => ({ label: q, q }));
}

/**
 * Periodic speech-bubble tips shown by the mascot when the panel is closed.
 * Each string is an English source key, translated via tr() at runtime.
 */
export const chatTips: string[] = [
  "Press N to create a new note quickly!",
  "Try Ctrl+K to search all your notes at once.",
  "You can set a reminder on any note — just open it and tap the clock icon.",
  "Your hidden vault is in Settings → Privacy. Your notes stay private.",
  "Pin your favorite notes to keep them on top of the grid!",
  "Double-click a label in the sidebar to select all notes with that label at once.",
];
