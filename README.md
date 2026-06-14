# Claude TTS

Claude（Claude Code・claude.ai）が返答を終えてユーザー待ちになったとき、自動で音声読み上げする仕組み一式。

| 対象 | 仕組み | 読み上げ内容 |
|------|--------|------------|
| **Claude Code（ターミナル/デスクトップ）** | Stop Hook → AivisSpeech / `say` | 10秒サマリー or 定型通知 |
| **claude.ai（Webブラウザ）** | Chrome拡張（Web Speech API） | 最後のアシスタントメッセージ |

> Claudeデスクトップアプリ（ネイティブ版）は内部WebViewのためChrome拡張が注入できず未対応。ブラウザで claude.ai を開けば拡張が動作する。

---

## 1. Claude Code 用 Stop Hook（`hooks/`）

Claudeがユーザー待ちになるたびに音声で合図する。主な特徴:

- **滑らかな声**: [AivisSpeech](https://aivis-project.com/)（高品質ニューラル日本語TTS）が起動していれば自動で使用。無ければ macOS `say`（Kyoko / Kyoko Enhanced）にフォールバック。
- **10秒サマリー**: アシスタントの最後のメッセージに `<!-- TTS: 要約 -->` が含まれていればそれを読み上げ。無ければ定型文「対応が完了しました。確認をお願いします。」。
- **全体ON/OFF** と **プロジェクト単位の許可**（どのプロジェクトで声応答するか）。

### セットアップ

```bash
mkdir -p ~/.claude/hooks
cp hooks/tts_say.sh hooks/tts_stop.sh hooks/tts_toggle.sh ~/.claude/hooks/
cp hooks/tts_config.example ~/.claude/hooks/tts_config
chmod +x ~/.claude/hooks/tts_say.sh ~/.claude/hooks/tts_stop.sh ~/.claude/hooks/tts_toggle.sh
```

`~/.claude/settings.json` に Stop フックを登録（`hooks/settings.example.json` 参照）:

```json
{
  "hooks": {
    "Stop": [
      { "matcher": "", "hooks": [ { "type": "command", "command": "~/.claude/hooks/tts_stop.sh" } ] }
    ]
  }
}
```

### 操作コマンド（`tts_toggle.sh`）

```bash
# 全体ON/OFF
~/.claude/hooks/tts_toggle.sh on | off | toggle | status

# プロジェクト単位の声応答許可
~/.claude/hooks/tts_toggle.sh mode all        # 全プロジェクトで読み上げ（既定）
~/.claude/hooks/tts_toggle.sh mode allowlist  # 許可したプロジェクトのみ
~/.claude/hooks/tts_toggle.sh allow [PATH]    # プロジェクトを許可（省略時カレント）
~/.claude/hooks/tts_toggle.sh deny  [PATH]    # 許可を解除
~/.claude/hooks/tts_toggle.sh list            # 許可一覧
```

例: trust_car_platform だけで読み上げる場合
```bash
tts_toggle.sh mode allowlist
cd ~/development/trust_car_platform && tts_toggle.sh allow
```

### 10秒サマリーの使い方

Claude（アシスタント）が応答の末尾に次のようなコメントを書くと、その1文だけが読み上げられる:

```html
<!-- TTS: 声を滑らかにし、プロジェクト許可機能を追加しました -->
```

マーカーが無い応答では定型文を読む。短い1文（10秒以内）を推奨。

### 音声品質

- **最良**: AivisSpeech をインストールし起動しておく（ニューラル音声。本リポジトリのフックが自動使用）。
- **次善**: システム設定 → アクセシビリティ → 読み上げコンテンツ → システムの声 → 日本語 →「Kyoko（拡張）」をダウンロード。

---

## 2. claude.ai 用 Chrome拡張（`chrome-extension/`）

claude.ai でClaudeの返答完了を `MutationObserver` で検知し、Web Speech APIで読み上げる。
音声・速度・ON/OFFはポップアップで設定可能。詳細は [chrome-extension/README.md](chrome-extension/README.md)。

### セットアップ

1. Chromeで `chrome://extensions` を開く
2. 「デベロッパーモード」をオン
3. 「パッケージ化されていない拡張機能を読み込む」→ `chrome-extension/` を選択

---

## ディレクトリ構成

```
claude-tts/
├── hooks/                      # Claude Code 用 Stop Hook
│   ├── tts_say.sh              # 共通発話（AivisSpeech優先・sayフォールバック）
│   ├── tts_stop.sh             # Stopフック本体（サマリー抽出・プロジェクト判定）
│   ├── tts_toggle.sh           # ON/OFF・プロジェクト許可の操作コマンド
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
