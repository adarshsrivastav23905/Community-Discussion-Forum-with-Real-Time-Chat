/** Extract unique @usernames from markdown/plain text. */
export function extractMentions(text: string): string[] {
  const out = new Set<string>();
  for (const m of (text ?? '').matchAll(/(?:^|[^\w])@([a-zA-Z0-9_]{3,20})\b/g)) out.add(m[1].toLowerCase());
  return [...out];
}
