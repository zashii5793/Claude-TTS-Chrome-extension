#!/bin/bash
# Claude TTS 共通発話スクリプト
# 使い方: tts_say.sh "読み上げるテキスト"
# 優先順位:
#   1) AivisSpeech Engine（高品質ニューラル音声）が応答すればそれで合成・再生
#   2) 応答しなければ macOS `say`（Kyoko / Kyoko (Enhanced)）にフォールバック
#
# 環境変数（任意・~/.claude/hooks/tts_config で設定可）:
#   AIVIS_PORT     … AivisSpeech Engineのポート（既定 10101）
#   AIVIS_SPEAKER  … 話者スタイルID（未指定なら/speakersの先頭を自動使用）

TEXT="$1"
[ -z "$TEXT" ] && exit 0

CONFIG="$HOME/.claude/hooks/tts_config"
[ -f "$CONFIG" ] && . "$CONFIG"
PORT="${AIVIS_PORT:-10101}"
ENGINE="http://127.0.0.1:${PORT}"

urlencode() {
    python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1]))' "$1"
}

speak_aivis() {
    # Engineが応答しなければ失敗を返す
    curl -s --max-time 1 "${ENGINE}/version" >/dev/null 2>&1 || return 1

    local speaker="$AIVIS_SPEAKER"
    if [ -z "$speaker" ]; then
        speaker=$(curl -s --max-time 3 "${ENGINE}/speakers" \
            | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d[0]["styles"][0]["id"])' 2>/dev/null)
    fi
    [ -z "$speaker" ] && return 1

    local tmp; tmp=$(mktemp /tmp/tts.XXXXXX.wav)
    local query
    query=$(curl -s --max-time 8 -X POST "${ENGINE}/audio_query?text=$(urlencode "$TEXT")&speaker=${speaker}")
    [ -z "$query" ] && { rm -f "$tmp"; return 1; }

    printf '%s' "$query" | curl -s --max-time 20 -X POST \
        "${ENGINE}/synthesis?speaker=${speaker}" \
        -H "Content-Type: application/json" -d @- -o "$tmp"

    if [ -s "$tmp" ]; then
        afplay "$tmp"
        rm -f "$tmp"
        return 0
    fi
    rm -f "$tmp"
    return 1
}

speak_say() {
    local voice="Kyoko"
    say -v "?" 2>/dev/null | grep -q "Kyoko (Enhanced)" && voice="Kyoko (Enhanced)"
    say -v "$voice" "$TEXT"
}

# AivisSpeech優先、ダメならsay
speak_aivis || speak_say
