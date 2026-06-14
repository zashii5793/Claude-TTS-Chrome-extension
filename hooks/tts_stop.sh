#!/bin/bash
# Claude Code Stop Hook - Claudeがユーザー待ちになったら定型通知を音声読み上げする
# 完了連絡・確認依頼の合図。本文は読まず固定メッセージのみ再生する。
# ON/OFFは ~/.claude/hooks/tts_config の TTS_ENABLED で制御（tts_toggle.shで切替）。

cat >/dev/null  # stdinのJSONは使わないが読み捨てる（パイプ詰まり防止）

# ON/OFF判定
CONFIG="$HOME/.claude/hooks/tts_config"
TTS_ENABLED=1
[ -f "$CONFIG" ] && . "$CONFIG"
[ "$TTS_ENABLED" = "1" ] || exit 0

# 拡張版Kyokoがあれば優先（無ければ標準Kyokoにフォールバック）
VOICE="Kyoko"
if say -v "?" 2>/dev/null | grep -q "Kyoko (Enhanced)"; then
    VOICE="Kyoko (Enhanced)"
fi

# バックグラウンドで読み上げ（Claude Codeをブロックしない）
( say -v "$VOICE" "対応が完了しました。確認をお願いします。" >/dev/null 2>&1 & )
