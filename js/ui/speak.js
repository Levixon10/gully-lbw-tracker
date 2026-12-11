// Announce the decision out loud, like a third umpire.
export function announce(result, enabled = true) {
  if (!enabled || !('speechSynthesis' in window) || !result?.ok) return;
  const pct = Math.round(result.confidence * 100);
  const text = result.decision.umpiresCall
    ? `Umpire's call. ${result.verdict === 'OUT' ? 'Out' : 'Not out'}.`
    : `${result.verdict === 'OUT' ? 'That is OUT' : 'Not out'}. ${pct} percent.`;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95; u.pitch = result.verdict === 'OUT' ? 1.05 : 0.95;
  speechSynthesis.speak(u);
}
