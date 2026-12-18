// Reads text aloud with the browser's built-in speech synthesis (no network, no audio files).
// Used for "repeat the question" (circle gesture). Silently does nothing if unsupported.
export function speak(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[^\p{L}\p{N}\s?.,!'-]/gu, ' '));
    u.rate = 0.9;
    synth.speak(u);
  } catch {
    /* unsupported */
  }
}
