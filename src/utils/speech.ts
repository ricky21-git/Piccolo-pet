/**
 * 🔊 英文發音：使用瀏覽器內建的 Web Speech API（speechSynthesis），不需要音檔。
 * 各平台聲音不同；優先挑比較自然的美式英文語音。
 */

const PREFERRED_VOICE_HINTS = [
  'Google US English',
  'Samantha',
  'Microsoft Aria',
  'Microsoft Jenny',
  'Microsoft Guy',
  'Natural',
  'Alex'
];

let cachedVoice: SpeechSynthesisVoice | null | undefined;

export function isSpeechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function pickVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice !== undefined) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null; // 語音清單還沒載入，下次再挑
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const us = english.filter((v) => v.lang.toLowerCase().replace('_', '-') === 'en-us');
  const pool = us.length > 0 ? us : english;
  cachedVoice =
    PREFERRED_VOICE_HINTS.map((hint) => pool.find((v) => v.name.includes(hint))).find(Boolean) ?? pool[0] ?? null;
  return cachedVoice;
}

if (isSpeechAvailable()) {
  // Chrome 的語音清單是非同步載入
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    cachedVoice = undefined;
  });
}

/** 唸出英文句子；slow = 🐢 慢速 */
export function speakEnglish(text: string, slow = false): void {
  if (!isSpeechAvailable() || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) utter.voice = voice;
  utter.lang = voice?.lang ?? 'en-US';
  utter.rate = slow ? 0.65 : 0.95;
  utter.pitch = 1;
  synth.speak(utter);
}

export function stopSpeaking(): void {
  if (isSpeechAvailable()) window.speechSynthesis.cancel();
}
