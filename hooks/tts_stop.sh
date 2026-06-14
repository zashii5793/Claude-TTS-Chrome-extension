#!/bin/bash
# Claude Code Stop Hook - Claudeがユーザー待ちになったら音声で合図する
#
# 読み上げ内容の決定順:
#   1) 最後のアシスタントメッセージ内の  <!-- TTS: 要約 -->  マーカー（10秒サマリー）
#   2) マーカーが無ければ定型文「対応が完了しました。確認をお願いします。」
#
# 制御（~/.claude/hooks/tts_config、tts_toggle.shで操作）:
#   TTS_ENABLED=1/0            … 全体ON/OFF
#   TTS_PROJECT_MODE=all|allowlist … allowlist時は許可プロジェクトのみ読み上げ
#   許可リスト: ~/.claude/hooks/tts_projects（1行1プロジェクトパス）

INPUT=$(cat)

CONFIG="$HOME/.claude/hooks/tts_config"
PROJECTS="$HOME/.claude/hooks/tts_projects"
HOOK_DIR="$HOME/.claude/hooks"

# --- 設定読み込み ---
TTS_ENABLED=1
TTS_PROJECT_MODE=all
[ -f "$CONFIG" ] && . "$CONFIG"
[ "$TTS_ENABLED" = "1" ] || exit 0

# --- 入力JSONから cwd と transcript_path を取得 ---
read -r CWD TRANSCRIPT < <(printf '%s' "$INPUT" | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
    print(d.get("cwd", ""), d.get("transcript_path", ""))
except Exception:
    print("", "")
' 2>/dev/null)
[ -z "$CWD" ] && CWD="$PWD"

# --- プロジェクト許可判定（allowlistモードのみ） ---
if [ "${TTS_PROJECT_MODE:-all}" = "allowlist" ]; then
    allowed=0
    if [ -f "$PROJECTS" ]; then
        while IFS= read -r p; do
            [ -z "$p" ] && continue
            case "$CWD" in "$p"|"$p"/*) allowed=1; break;; esac
        done < "$PROJECTS"
    fi
    [ "$allowed" = "1" ] || exit 0
fi

# --- 読み上げテキストの決定（サマリーマーカー優先） ---
MESSAGE=""
if [ -n "$TRANSCRIPT" ] && [ -f "$TRANSCRIPT" ]; then
    MESSAGE=$(python3 -c '
import json, sys, re
path = sys.argv[1]
text = ""
try:
    with open(path, encoding="utf-8") as f:
        lines = f.readlines()
    for line in reversed(lines):
        line = line.strip()
        if not line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        msg = o.get("message", {})
        if not isinstance(msg, dict) or msg.get("role") != "assistant":
            continue
        c = msg.get("content", "")
        if isinstance(c, list):
            t = " ".join(b.get("text", "") for b in c if b.get("type") == "text").strip()
        else:
            t = str(c)
        if t:
            text = t
            break
except Exception:
    text = ""
# <!-- TTS: ... --> マーカーを抽出（10秒サマリー）
m = re.search(r"<!--\s*TTS:\s*(.+?)\s*-->", text, re.S)
print(m.group(1).strip() if m else "")
' "$TRANSCRIPT" 2>/dev/null)
fi

[ -z "$MESSAGE" ] && MESSAGE="対応が完了しました。確認をお願いします。"

# --- 発話（AivisSpeech優先・sayフォールバック）をバックグラウンドで ---
( "$HOOK_DIR/tts_say.sh" "$MESSAGE" >/dev/null 2>&1 & )
