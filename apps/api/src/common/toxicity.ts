// Deliberately tiny stub. Swap for a real classifier (Perspective API, a local model, ...).
const BAD_WORDS = ['idiot', 'stupid', 'moron', 'trash', 'shut up', 'kill yourself', 'scam'];

/** Returns a 0..1 score combining abusive words, link spam and shouting. */
export function toxicityScore(text: string): number {
  const raw = text ?? '';
  const t = raw.toLowerCase();
  const hits = BAD_WORDS.filter((w) => t.includes(w)).length;
  const links = (t.match(/https?:\/\//g) ?? []).length;
  const letters = raw.replace(/[^a-z]/gi, '');
  const shouting = letters.length > 20 && raw === raw.toUpperCase() ? 0.3 : 0;
  return Math.min(1, hits * 0.4 + Math.max(0, links - 2) * 0.2 + shouting);
}

export const TOXICITY_THRESHOLD = 0.6;
