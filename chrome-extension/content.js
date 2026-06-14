// Claude TTS - content script
// claude.ai でアシスタントの最後のメッセージを検知し、ストリーミング終了後に音声読み上げする。

(() => {
  "use strict";

  // ---- 設定（popup から storage 経由で上書きされる） ----
  const DEFAULT_SETTINGS = {
    enabled: true,
    voiceURI: "", // 空ならブラウザ既定の日本語音声を自動選択
    rate: 1.0,
    pitch: 1.0,
    volume: 1.0,
    maxChars: 600, // 長文は先頭 maxChars 文字のみ読み上げ
  };
  let settings = { ...DEFAULT_SETTINGS };

  chrome.storage.sync.get(DEFAULT_SETTINGS, (stored) => {
    settings = { ...DEFAULT_SETTINGS, ...stored };
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in settings) settings[key] = newValue;
    }
  });

  // ---- 音声合成 ----
  let voices = [];
  function loadVoices() {
    voices = window.speechSynthesis.getVoices();
  }
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;

  function pickVoice() {
    if (!voices.length) loadVoices();
    // 設定で明示指定があればそれを優先
    if (settings.voiceURI) {
      const v = voices.find((v) => v.voiceURI === settings.voiceURI);
      if (v) return v;
    }
    // 日本語音声だけ抽出
    const jaVoices = voices.filter(
      (v) => /ja[-_]?JP/i.test(v.lang) || /^ja/i.test(v.lang)
    );
    if (!jaVoices.length) return voices[0] || null;

    // 高品質音声を優先（macOSの自然な声・Googleの声を上位に）
    const PREFERRED = [
      "kyoko",
      "o-ren",
      "otoya",
      "hattori",
      "siri",
      "google", // Google 日本語（Chrome内蔵・比較的自然）
    ];
    const score = (v) => {
      const name = v.name.toLowerCase();
      const idx = PREFERRED.findIndex((p) => name.includes(p));
      let s = idx === -1 ? PREFERRED.length : idx;
      // ローカル音声はネット遅延が無く途切れにくいので少し優遇
      if (v.localService) s -= 0.5;
      return s;
    };
    jaVoices.sort((a, b) => score(a) - score(b));
    return jaVoices[0];
  }

  // 読み上げ用にテキストを整形（記号の棒読みを防いで自然にする）
  function cleanForSpeech(text) {
    let t = text;
    t = t.replace(/```[\s\S]*?```/g, "。"); // コードブロック
    t = t.replace(/`([^`]+)`/g, "$1"); // インラインコード
    t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, ""); // 画像
    t = t.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"); // リンクはテキストだけ
    t = t.replace(/https?:\/\/\S+/g, "リンク"); // 生URL
    t = t.replace(/^#{1,6}\s+/gm, ""); // 見出しの #
    t = t.replace(/^\s*>+\s?/gm, ""); // 引用の >
    t = t.replace(/(\*\*|__)(.*?)\1/g, "$2"); // 太字
    t = t.replace(/(\*|_)(.*?)\1/g, "$2"); // 斜体
    t = t.replace(/~~(.*?)~~/g, "$1"); // 打ち消し
    t = t.replace(/^\s*[-*+]\s+/gm, "、"); // 箇条書き → 読点
    t = t.replace(/^\s*\d+\.\s+/gm, "、"); // 番号リスト → 読点
    t = t.replace(/\|/g, " "); // 表の区切り
    t = t.replace(/^[-=_]{3,}\s*$/gm, ""); // 罫線
    // 絵文字・記号系を除去
    t = t.replace(
      /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}️‍]/gu,
      ""
    );
    t = t.replace(/\n{2,}/g, "。"); // 段落区切り → 句点で間をつくる
    t = t.replace(/\n/g, "、"); // 改行 → 読点
    t = t.replace(/[ \t]{2,}/g, " ");
    t = t.replace(/[。、]{2,}/g, (m) => m[0]); // 句読点の重複を整理
    return t.trim();
  }

  // 文単位に分割（Chromeの長文途切れバグ対策＋自然な区切り）
  function splitIntoChunks(text, limit = 160) {
    const sentences = text.split(/(?<=[。！？!?])/);
    const chunks = [];
    let buf = "";
    for (const s of sentences) {
      if ((buf + s).length > limit && buf) {
        chunks.push(buf);
        buf = s;
      } else {
        buf += s;
      }
    }
    if (buf.trim()) chunks.push(buf);
    return chunks;
  }

  let resumeTimer = null;
  function speak(text) {
    if (!text) return;
    let body = cleanForSpeech(text);
    if (!body) return;
    if (settings.maxChars > 0 && body.length > settings.maxChars) {
      body = body.slice(0, settings.maxChars) + "。以下省略。";
    }

    window.speechSynthesis.cancel(); // 直前の読み上げを中断
    if (resumeTimer) clearInterval(resumeTimer);

    const v = pickVoice();
    const chunks = splitIntoChunks(body);
    for (const chunk of chunks) {
      const u = new SpeechSynthesisUtterance(chunk);
      if (v) {
        u.voice = v;
        u.lang = v.lang;
      } else {
        u.lang = "ja-JP";
      }
      u.rate = settings.rate;
      u.pitch = settings.pitch;
      u.volume = settings.volume;
      window.speechSynthesis.speak(u);
    }

    // Chromeは長い読み上げで約15秒後に勝手に一時停止するバグがある。
    // 定期的にresume()して途切れを防ぐ。
    resumeTimer = setInterval(() => {
      if (!window.speechSynthesis.speaking) {
        clearInterval(resumeTimer);
        resumeTimer = null;
        return;
      }
      window.speechSynthesis.resume();
    }, 5000);
  }

  // ---- アシスタントメッセージの抽出 ----
  // claude.ai のDOMは変わりやすいため、複数のセレクタを順に試す。
  const MESSAGE_SELECTORS = [
    ".font-claude-message",
    '[data-testid="assistant-message"]',
    'div[data-is-streaming]',
  ];

  function getAssistantMessages() {
    for (const sel of MESSAGE_SELECTORS) {
      const nodes = document.querySelectorAll(sel);
      if (nodes.length) return Array.from(nodes);
    }
    return [];
  }

  function getLastAssistantMessage() {
    const msgs = getAssistantMessages();
    return msgs.length ? msgs[msgs.length - 1] : null;
  }

  // ストリーミング中かどうかを判定（属性ベース＋停止ボタンの有無）
  function isStreaming(el) {
    if (el && el.closest) {
      const streamFlag = el.closest("[data-is-streaming]");
      if (streamFlag) {
        const v = streamFlag.getAttribute("data-is-streaming");
        if (v === "true") return true;
        if (v === "false") return false;
      }
    }
    // フォールバック: 「停止」系ボタンが画面にあれば生成中とみなす
    const stopBtn = document.querySelector(
      'button[aria-label*="止"], button[aria-label*="Stop"], button[aria-label*="stop"]'
    );
    return !!stopBtn;
  }

  function extractText(el) {
    if (!el) return "";
    // コードブロックは読み上げから除外して読みやすくする
    const clone = el.cloneNode(true);
    clone.querySelectorAll("pre, code").forEach((n) => n.remove());
    return (clone.innerText || clone.textContent || "").trim();
  }

  // ---- 完了検知（デバウンス方式） ----
  const spoken = new WeakSet(); // 既に読み上げたメッセージ要素
  let pendingEl = null;
  let lastText = "";
  let debounceTimer = null;
  const DEBOUNCE_MS = 1200; // 文字が増えなくなってからこの時間で「完了」とみなす

  // 初回ロード時に既存メッセージは「読み上げ済み」扱いにする（過去ログを読み上げない）
  function markExistingAsSpoken() {
    getAssistantMessages().forEach((el) => spoken.add(el));
  }

  function scheduleSpeak(el) {
    const text = extractText(el);
    if (text === lastText && pendingEl === el) return; // 変化なし
    lastText = text;
    pendingEl = el;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      // 一定時間テキストが変化しておらず、ストリーミングも終わっていれば読み上げ
      if (!settings.enabled) return;
      if (isStreaming(el)) {
        // まだ生成中なら再スケジュール
        scheduleSpeak(el);
        return;
      }
      if (spoken.has(el)) return;
      const finalText = extractText(el);
      if (!finalText) return;
      spoken.add(el);
      speak(finalText);
    }, DEBOUNCE_MS);
  }

  // ---- DOM監視 ----
  const observer = new MutationObserver(() => {
    const el = getLastAssistantMessage();
    if (!el) return;
    if (spoken.has(el)) return;
    scheduleSpeak(el);
  });

  function start() {
    markExistingAsSpoken();
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    console.log("[Claude TTS] 監視を開始しました");
  }

  if (document.body) {
    start();
  } else {
    window.addEventListener("DOMContentLoaded", start);
  }

  // ページ遷移（SPA）でも継続動作するよう、history APIをフック
  const reset = () => {
    window.speechSynthesis.cancel();
    setTimeout(markExistingAsSpoken, 500);
  };
  const origPush = history.pushState;
  history.pushState = function (...args) {
    origPush.apply(this, args);
    reset();
  };
  window.addEventListener("popstate", reset);
})();
