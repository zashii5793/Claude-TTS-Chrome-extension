# Claude TTS

Claude（Claude Code・claude.ai）が返答を終えてユーザー待ちになったとき、自動で音声読み上げする仕組み一式。

2つの対象を別々の仕組みでカバーする。

| 対象 | 仕組み | 読み上げ内容 |
|------|--------|------------|
| **Claude Code（ターミナル/デスクトップ）** | Stop Hook → macOS `say` | 定型通知（完了・確認の合図） |
| **claude.ai（Webブラウザ）** | Chrome拡張（Web Speech API） | 最後のアシスタントメッセージ |

> Claudeデスクトップアプリ（ネイティブ版）は内部WebViewのためChrome拡張が注入できず、現状は未対応。ブラウザで claude.ai を開けば拡張が動作する。

---

## 1. Claude Code 用 Stop Hook（`hooks/`）

Claudeがユーザー待ちになるたびに、macOSの`say`コマンドで定型メッセージ「対応が完了しました。確認をお願いします。」を読み上げる。本文は読まず、合図だけを鳴らす設計。

### セットアップ

```bash
# スクリプトを配置
mkdir -p ~/.claude/hooks
cp hooks/tts_stop.sh   ~/.claude/hooks/
cp hooks/tts_toggle.sh ~/.claude/hooks/
cp hooks/tts_config.example ~/.claude/hooks/tts_config
chmod +x ~/.claude/hooks/tts_stop.sh ~/.claude/hooks/tts_toggle.sh

# ~/.claude/settings.json に Stop フックを登録（settings.example.json を参照）
```

`~/.claude/settings.json` に以下を追加（既存設定がある場合は `hooks` をマージ）:

```json
{
  "hooks": {
    "Stop": [
      { "matcher": "", "hooks": [ { "type": "command", "command": "~/.claude/hooks/tts_stop.sh" } ] }
    ]
  }
}
```

### ON/OFF 切り替え

```bash
~/.claude/hooks/tts_toggle.sh        # 反転（ON⇔OFF）
~/.claude/hooks/tts_toggle.sh off    # 無効化
~/.claude/hooks/tts_toggle.sh on     # 有効化
~/.claude/hooks/tts_toggle.sh status # 現在の状態を表示
```

状態は `~/.claude/hooks/tts_config`（`TTS_ENABLED=1/0`）に保存される。

### 音声品質（推奨）

標準のKyokoは機械的なので、高品質版の導入を推奨。
**システム設定 → アクセシビリティ → 読み上げコンテンツ → システムの声 → 日本語 →
「Kyoko（拡張）」をダウンロード**。導入後は`tts_stop.sh`が自動で`Kyoko (Enhanced)`を選ぶ。

---

## 2. claude.ai 用 Chrome拡張（`chrome-extension/`）

claude.ai でClaudeの返答完了を`MutationObserver`で検知し、Web Speech APIで読み上げる。
音声・速度・ON/OFFはポップアップで設定可能。

### セットアップ

1. Chromeで `chrome://extensions` を開く
2. 「デベロッパーモード」をオン
3. 「パッケージ化されていない拡張機能を読み込む」→ `chrome-extension/` を選択
4. claude.ai を開くと自動で有効化

詳細は [chrome-extension/README.md](chrome-extension/README.md) を参照。

---

## ディレクトリ構成

```
claude-tts/
├── hooks/                      # Claude Code 用 Stop Hook
│   ├── tts_stop.sh             # 読み上げ本体（定型通知）
│   ├── tts_toggle.sh           # ON/OFF 切り替え
│   ├── tts_config.example      # 設定サンプル
│   └── settings.example.json   # settings.json への登録例
├── chrome-extension/           # claude.ai 用 Chrome拡張（Manifest V3）
│   ├── manifest.json
│   ├── content.js
│   ├── popup.html / popup.js
│   ├── icon128.png
│   └── README.md
├── .gitignore
└── README.md
```
