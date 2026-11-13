// Read-aloud: speaks instructions and feedback with the browser's own voice
// (Web Speech API). Nothing leaves the device. Off by default; the 🗣️ button
// turns it on. Speech is cancelled when sound examples or the microphone start.

// Turn on-screen text into something a voice can say: no emoji or symbols,
// musical signs spelled out.
export function speakable(text) {
  return String(text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/♯|#(?=\b|\s|$)/g, ' sharp')
    .replace(/♭/g, ' flat')
    .replace(/→/g, ' to ')
    .replace(/[—–]/g, ', ')
    .replace(/[“”"]/g, '')
    .replace(/&amp;/g, 'and')
    .replace(/\bBPM\b/g, 'beats per minute')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2460}-\u{27BF}\u{2900}-\u{2BFF}\u{FE0F}\u{200D}\u{1D100}-\u{1D1FF}]/gu, ' ')
    .replace(/[·•▶◀▲▼✔✖]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?])/g, '$1')
    .trim();
}

export function createSpeech({ isOn, synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
  const supported = !!synth && typeof Utterance === 'function';
  let lastText = '';
  let lastAt = 0;
  return {
    supported,
    speak(text, { force = false } = {}) {
      if (!supported || (!force && !isOn())) return false;
      const say = speakable(text);
      if (!say) return false;
      const now = Date.now();
      if (say === lastText && now - lastAt < 1500) return false; // the same line twice in a row
      lastText = say; lastAt = now;
      try {
        synth.cancel();
        const u = new Utterance(say);
        u.rate = 0.95;
        u.pitch = 1.05;
        u.lang = 'en-US';
        synth.speak(u);
        return true;
      } catch { return false; }
    },
    cancel() { try { if (supported) synth.cancel(); } catch { /* nothing to stop */ } },
  };
}
