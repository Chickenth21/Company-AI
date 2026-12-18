'use strict';

const fs = require('node:fs');

const MAX_STDIN_BYTES = 65536;
const MAX_READ_RETRIES = 64;

// Thứ tự quan trọng: kiểm tra cờ đa phương án trước. Lookahead kết thúc tường minh
// chặn từ ghép (#do-something, #do123, abc#do, #council-v2, #council123) và URL fragment
// (/#do, /#council) trong khi hỗ trợ dấu câu, ngoặc, nháy và backtick bao quanh.
const TASK_ALL_FLAG_RE =
  /(?:^|[\s"'`(\[{<“‘])#(?:doall|taskall)(?=$|[\s.,!?;:)"'`\]}>”’])/i;
const TASK_FLAG_RE =
  /(?:^|[\s"'`(\[{<“‘])#(?:do|task)(?=$|[\s.,!?;:)"'`\]}>”’])/i;
const COUNCIL_FLAG_RE =
  /(?:^|[\s"'`(\[{<“‘])#council(?=$|[\s.,!?;:)"'`\]}>”’])/i;

const TASK_ALL_MESSAGE =
  '[ai-company] Phát hiện #doall/#taskall: Bắt buộc chạy chế độ ĐA PHƯƠNG ÁN (BA -> 2 Architect độc lập, chọn 1 Spec theo 4 tiêu chí cố định -> Tester Test-First -> 2-3 Dev song song ở Workspace "branch" -> Trọng tài công cụ: Hard Gate + test Tester + git diff --numstat nhỏ nhất -> git apply (không commit/merge/push) -> Hard Gate lại -> Review 3 góc song song -> Tester nghiệm thu), context sạch (Reviewer/Tester không đọc 02b-dev-handoff.md), đọc .agents/lessons.md và .agents/workflows/doall-playbook.md (hoặc bản Global Plugin ~/.gemini/config/plugins/ai-company/workflows/doall-playbook.md nếu repo chưa có), ghi .agents/tasks/<YYYY-MM-DD-slug>/status.md realtime, không tự build/commit/push/merge.';

const TASK_MESSAGE =
  '[ai-company] Phát hiện #do/#task: Bắt buộc chạy đúng quy trình Công ty AI (Fast Track: Dev -> Tester nhẹ -> DONE; Full Flow: BA <-> Architect -> Tester Test-First -> Dev -> Hard Gate công cụ -> Reviewer (3 góc nếu >= 4 file) -> Tester), context sạch (Reviewer/Tester không đọc 02b-dev-handoff.md, dùng Mẫu Prompt Điều Phối Cố Định), đọc .agents/lessons.md, ghi .agents/tasks/<YYYY-MM-DD-slug>/status.md realtime, tuân thủ Iron Law (chỉ báo PASS/DONE khi có kết quả chạy mới nhất), không tự chạy build/git write.';

const COUNCIL_MESSAGE =
  '[ai-company] Phát hiện #council: Bắt buộc kích hoạt Hội đồng Đa góc (skill council-debate, Cấp 2: Diverge -> Red-Team/Pre-Mortem -> Mitigate -> Clean Synthesis) với trần cứng tối đa 3 lượt ([CHỐT TẠM — BEST AVAILABLE 3/3] nếu chạm lượt 3), ghi nhật ký vào 01b-debate-log.md và xuất bản 01c-council-synthesis.md trong .agents/tasks/<YYYY-MM-DD-slug>/, đọc .agents/lessons.md, tuân thủ Vùng Cấm và không tự chạy build/git write.';

// Lưu ý: nhánh #do + #council tuyệt đối không chứa chuỗi '#doall' để giữ contract test EC-01.
const DO_COUNCIL_MESSAGE =
  '[ai-company] Phát hiện #do/#task kết hợp #council: Bắt buộc chạy quy trình Công ty AI (điều phối COO Auto-Router 4 Khối) VÀ họp Hội đồng Đa góc (skill council-debate, Cấp 2: Diverge -> Red-Team/Pre-Mortem -> Mitigate -> Clean Synthesis, trần cứng 3 lượt, xuất 01c-council-synthesis.md) trước khi sang Tester Test-First -> Dev -> Hard Gate -> Reviewer -> Tester, context sạch, đọc .agents/lessons.md, ghi status.md realtime, không tự chạy build/git write.';

const DO_ALL_COUNCIL_MESSAGE =
  '[ai-company] Phát hiện #doall/#taskall kết hợp #council: Bắt buộc họp Hội đồng Đa góc (skill council-debate, Cấp 2, trần cứng 3 lượt, xuất 01c-council-synthesis.md) gắn với chế độ ĐA PHƯƠNG ÁN #doall (2 Architect độc lập -> Tester Test-First -> 2-3 Dev song song ở Workspace "branch" -> Trọng tài công cụ Hard Gate + git diff --numstat nhỏ nhất -> git apply -> Hard Gate lại -> Review 3 góc -> Tester nghiệm thu), context sạch, đọc .agents/lessons.md và .agents/workflows/doall-playbook.md (hoặc bản Global Plugin ~/.gemini/config/plugins/ai-company/workflows/doall-playbook.md nếu repo chưa có), ghi status.md realtime, không tự build/commit/push/merge.';

function failOpen() {
  process.stdout.write('{}\n');
  process.exit(0);
}

function readStdinBounded() {
  if (typeof fs.readSync === 'function' && typeof Buffer !== 'undefined') {
    const chunks = [];
    let totalBytes = 0;
    let retries = 0;
    const chunkBuf = Buffer.allocUnsafe(4096);
    while (true) {
      let bytesRead = 0;
      try {
        bytesRead = fs.readSync(0, chunkBuf, 0, chunkBuf.length, null);
        retries = 0;
      } catch (err) {
        if (err && (err.code === 'EAGAIN' || err.code === 'EINTR')) {
          retries += 1;
          if (retries > MAX_READ_RETRIES) {
            return null;
          }
          continue;
        }
        if (err && err.code === 'EOF') {
          break;
        }
        return null;
      }
      if (bytesRead === 0) {
        break;
      }
      totalBytes += bytesRead;
      if (totalBytes > MAX_STDIN_BYTES) {
        return null;
      }
      chunks.push(Buffer.from(chunkBuf.subarray(0, bytesRead)));
    }
    return Buffer.concat(chunks, totalBytes).toString('utf8');
  }

  const rawText = fs.readFileSync(0, 'utf8');
  if (typeof rawText !== 'string' || rawText.length > MAX_STDIN_BYTES) {
    return null;
  }
  return rawText;
}

try {
  const bounded = readStdinBounded();
  if (bounded === null) {
    failOpen();
  }
  const raw = bounded.trim();
  if (!raw) {
    failOpen();
  }

  const input = JSON.parse(raw);
  // PreInvocation stdin không có turnId/messageId (chỉ có conversationId/lastUserInput/invocationNum);
  // không dedup stateful để tránh false-negative khi Giám đốc gửi lại lệnh giống nhau ở lượt mới.
  if (Number(input.invocationNum) !== 1) {
    failOpen();
  }

  const userText = typeof input.lastUserInput === 'string' ? input.lastUserInput : '';
  const hasDoAll = TASK_ALL_FLAG_RE.test(userText);
  const hasDo = TASK_FLAG_RE.test(userText);
  const hasCouncil = COUNCIL_FLAG_RE.test(userText);

  let message;
  if (hasDoAll && hasCouncil) {
    message = DO_ALL_COUNCIL_MESSAGE;
  } else if (hasDoAll) {
    message = TASK_ALL_MESSAGE;
  } else if (hasDo && hasCouncil) {
    message = DO_COUNCIL_MESSAGE;
  } else if (hasDo) {
    message = TASK_MESSAGE;
  } else if (hasCouncil) {
    message = COUNCIL_MESSAGE;
  } else {
    failOpen();
  }

  process.stdout.write(
    JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: message,
          },
        },
      ],
    }) + '\n'
  );
} catch {
  failOpen();
}
