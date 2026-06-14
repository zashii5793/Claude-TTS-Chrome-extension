#!/bin/bash
# Claude TTS 読み上げ ON/OFF 切り替え
# 使い方: tts_toggle.sh [on|off|toggle|status]
#   引数なし または toggle … 現在の状態を反転
#   on  … 読み上げ有効
#   off … 読み上げ無効
#   status … 現在の状態を表示

CONFIG="$HOME/.claude/hooks/tts_config"

cur=1
[ -f "$CONFIG" ] && . "$CONFIG" && cur="${TTS_ENABLED:-1}"

case "${1:-toggle}" in
    on)     new=1 ;;
    off)    new=0 ;;
    toggle) [ "$cur" = "1" ] && new=0 || new=1 ;;
    status)
        [ "$cur" = "1" ] && echo "読み上げ: ON" || echo "読み上げ: OFF"
        exit 0 ;;
    *)
        echo "usage: tts_toggle.sh [on|off|toggle|status]"
        exit 1 ;;
esac

echo "TTS_ENABLED=$new" > "$CONFIG"
[ "$new" = "1" ] && echo "読み上げ: ON" || echo "読み上げ: OFF"
