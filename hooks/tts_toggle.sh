#!/bin/bash
# Claude TTS 制御コマンド
#
# 全体ON/OFF:
#   tts_toggle.sh on | off | toggle | status
#
# プロジェクト単位の声応答許可:
#   tts_toggle.sh mode all|allowlist   … 判定モード切替
#                                         all=全プロジェクトで読み上げ
#                                         allowlist=許可したプロジェクトのみ
#   tts_toggle.sh allow [PATH]         … プロジェクトを許可（省略時カレント）
#   tts_toggle.sh deny  [PATH]         … 許可を解除（省略時カレント）
#   tts_toggle.sh list                 … 許可プロジェクト一覧

CONFIG="$HOME/.claude/hooks/tts_config"
PROJECTS="$HOME/.claude/hooks/tts_projects"

# 現在値読み込み
TTS_ENABLED=1
TTS_PROJECT_MODE=all
[ -f "$CONFIG" ] && . "$CONFIG"

# 設定ファイルを書き戻す（既存の値を保持）
write_config() {
    {
        echo "TTS_ENABLED=${TTS_ENABLED}"
        echo "TTS_PROJECT_MODE=${TTS_PROJECT_MODE}"
        [ -n "$AIVIS_PORT" ]    && echo "AIVIS_PORT=${AIVIS_PORT}"
        [ -n "$AIVIS_SPEAKER" ] && echo "AIVIS_SPEAKER=${AIVIS_SPEAKER}"
    } > "$CONFIG"
}

show_status() {
    [ "$TTS_ENABLED" = "1" ] && echo "読み上げ: ON" || echo "読み上げ: OFF"
    echo "判定モード: ${TTS_PROJECT_MODE}"
    if [ "$TTS_PROJECT_MODE" = "allowlist" ]; then
        echo "許可プロジェクト:"
        if [ -s "$PROJECTS" ]; then sed 's/^/  - /' "$PROJECTS"; else echo "  (なし)"; fi
    fi
}

cmd="${1:-toggle}"
case "$cmd" in
    on)     TTS_ENABLED=1; write_config; echo "読み上げ: ON" ;;
    off)    TTS_ENABLED=0; write_config; echo "読み上げ: OFF" ;;
    toggle) [ "$TTS_ENABLED" = "1" ] && TTS_ENABLED=0 || TTS_ENABLED=1
            write_config; [ "$TTS_ENABLED" = "1" ] && echo "読み上げ: ON" || echo "読み上げ: OFF" ;;
    status) show_status ;;
    mode)
        case "$2" in
            all|allowlist) TTS_PROJECT_MODE="$2"; write_config; echo "判定モード: ${TTS_PROJECT_MODE}" ;;
            *) echo "usage: tts_toggle.sh mode all|allowlist"; exit 1 ;;
        esac ;;
    allow)
        target="${2:-$PWD}"
        touch "$PROJECTS"
        if grep -qxF "$target" "$PROJECTS" 2>/dev/null; then
            echo "既に許可済み: $target"
        else
            echo "$target" >> "$PROJECTS"
            echo "許可に追加: $target"
        fi
        # allowは通常allowlist運用とセットなので案内
        [ "$TTS_PROJECT_MODE" = "all" ] && echo "（注）現在モードは all。許可リストを使うには: tts_toggle.sh mode allowlist" ;;
    deny)
        target="${2:-$PWD}"
        if [ -f "$PROJECTS" ] && grep -qxF "$target" "$PROJECTS" 2>/dev/null; then
            grep -vxF "$target" "$PROJECTS" > "${PROJECTS}.tmp" && mv "${PROJECTS}.tmp" "$PROJECTS"
            echo "許可を解除: $target"
        else
            echo "許可リストに無し: $target"
        fi ;;
    list)
        if [ -s "$PROJECTS" ]; then cat "$PROJECTS"; else echo "(許可プロジェクトなし)"; fi ;;
    *)
        echo "usage: tts_toggle.sh on|off|toggle|status|mode <all|allowlist>|allow [PATH]|deny [PATH]|list"
        exit 1 ;;
esac
