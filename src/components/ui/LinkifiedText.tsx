import React from 'react';

// Explicit http(s):// URLs only — bare domains and other schemes are left as text.
// The capture group matters: String.split only keeps the separators in the
// result when the pattern captures them.
const URL_PATTERN = /(https?:\/\/[^\s]+)/gi;
const TRAILING_PUNCTUATION = /[.,;:!?'"`]/;

/**
 * Trim sentence punctuation and unmatched closing brackets from a URL's end so
 * prose like "Read https://x.com/a_(b)." links without swallowing the period or
 * a `)` that belongs to the sentence. Balanced brackets inside the URL survive.
 */
function trimUrlTrailing(url: string): string {
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1];
    if (TRAILING_PUNCTUATION.test(ch)) {
      end -= 1;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      const head = url.slice(0, end);
      const open = (head.match(/[(\[{]/g) ?? []).length;
      const close = (head.match(/[)\]}]/g) ?? []).length;
      if (close > open) {
        end -= 1;
        continue;
      }
    }
    break;
  }
  return url.slice(0, end);
}

interface LinkifiedTextProps {
  /** Plain text (e.g. a user-supplied description) whose http(s) URLs become links */
  text: string;
}

/**
 * Renders plain text with explicit http(s):// URLs as clickable links
 * (new tab, no referrer). Non-URL text is passed through unchanged, so parent
 * classes like whitespace-pre-line / line-clamp still apply. URLs come from a
 * scheme-pinned regex and render as React nodes — no HTML injection surface.
 */
export const LinkifiedText: React.FC<LinkifiedTextProps> = ({ text }) => {
  if (!text) return null;
  const nodes = text.split(URL_PATTERN).map((part, index) => {
    if (index % 2 === 0) return part;
    const url = trimUrlTrailing(part);
    const scheme = url.match(/^https?:\/\//i);
    if (!scheme || url.length === scheme[0].length) return part;
    return [
      <a
        key={index}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-orange-400 hover:underline break-all"
      >
        {url}
      </a>,
      url.length < part.length ? part.slice(url.length) : null,
    ];
  });
  return <>{nodes.flat()}</>;
};