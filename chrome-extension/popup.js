// Claude TTS - popup script（設定UIの制御）

const DEFAULTS = {
  enabled: true,
  voiceURI: "",
  rate: 1.0,
  pitch: 1.0,
  volume: 1.0,
  maxChars: 600,
};

const $ = (id) => document.getElementById(id);

// 利用可能な音声を <select> に充填（日本語を上に並べる）
function populateVoices(selectedURI) {
  const select = $("voice");
  let voices = window.speechSynthesis.getVoices();
  if (!voices.length) return false;

  voices = voices.slice().sort((a, b) => {
    const ja = (v) => (/^ja/i.test(v.lang) ? 0 : 1);
    return ja(a) - ja(b) || a.lang.localeCompare(b.lang);
  });

  select.innerHTML = "";
  const auto = document.createElement("option");
  auto.value = "";
  auto.textContent = "自動（日本語優先）";
  select.appendChild(auto);

  for (const v of voices) {
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = `${v.name}（${v.lang}）`;
    if (v.voiceURI === selectedURI) opt.selected = true;
    select.appendChild(opt);
  }
  return true;
}

function save() {
  const data = {
    enabled: $("enabled").checked,
    voiceURI: $("voice").value,
    rate: parseFloat($("rate").value),
    pitch: parseFloat($("pitch").value),
    volume: parseFloat($("volume").value),
    maxChars: DEFAULTS.maxChars,
  };
  chrome.storage.sync.set(data);
}

function bindRange(id) {
  const el = $(id);
  const out = $(id + "Val");
  const update = () => (out.textContent = parseFloat(el.value).toFixed(1));
  el.addEventListener("input", update);
  el.addEventListener("change", save);
  return update;
}

function init() {
  chrome.storage.sync.get(DEFAULTS, (s) => {
    $("enabled").checked = s.enabled;
    $("rate").value = s.rate;
    $("pitch").value = s.pitch;
    $("volume").value = s.volume;
    $("rateVal").textContent = Number(s.rate).toFixed(1);
    $("pitchVal").textContent = Number(s.pitch).toFixed(1);
    $("volumeVal").textContent = Number(s.volume).toFixed(1);

    // 音声リストは非同期で読み込まれることがある
    if (!populateVoices(s.voiceURI)) {
      window.speechSynthesis.onvoiceschanged = () => populateVoices(s.voiceURI);
    }
  });

  $("enabled").addEventListener("change", save);
  $("voice").addEventListener("change", save);
  bindRange("rate");
  bindRange("pitch");
  bindRange("volume");

  $("test").addEventListener("click", () => {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(
      "こんにちは。Claudeの読み上げ設定はこちらです。"
    );
    const uri = $("voice").value;
    const voices = window.speechSynthesis.getVoices();
    const v =
      voices.find((v) => v.voiceURI === uri) ||
      voices.find((v) => /^ja/i.test(v.lang));
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else {
      u.lang = "ja-JP";
    }
    u.rate = parseFloat($("rate").value);
    u.pitch = parseFloat($("pitch").value);
    u.volume = parseFloat($("volume").value);
    window.speechSynthesis.speak(u);
  });
}

document.addEventListener("DOMContentLoaded", init);
