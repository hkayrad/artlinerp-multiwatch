import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LinkifiedText } from './LinkifiedText';

/**
 * WHY these pins: descriptions are user-supplied free text, so linkifying must
 * never change what non-URL text looks like, must never create a link from an
 * unsafe scheme (javascript:/data:), and must not swallow the sentence
 * punctuation that follows a pasted URL.
 */

function render(text: string): string {
  return renderToStaticMarkup(<LinkifiedText text={text} />);
}

describe('LinkifiedText', () => {
  it('leaves text without URLs untouched', () => {
    // The common case must render byte-identical to the old plain text node.
    expect(render('RP sahne çalışması. Çok güzel olmuş.')).toBe('RP sahne çalışması. Çok güzel olmuş.');
    expect(render('')).toBe('');
  });

  it('links explicit http and https URLs in a new tab without referrer', () => {
    const html = render('Bak: https://www.kick.com/artline ve http://ornek.org');
    expect(html).toContain('<a href="https://www.kick.com/artline" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('<a href="http://ornek.org" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('Bak: ');
    expect(html).toContain(' ve ');
  });

  it('links every URL in a multi-line description', () => {
    const html = render('https://a.com\nhttps://b.org/x');
    expect(html.match(/<a /g)).toHaveLength(2);
  });

  it('keeps trailing sentence punctuation out of the URL', () => {
    // "Git: https://x.com/a." — the period belongs to the sentence, not the link.
    const html = render('Git: https://x.com/a.');
    expect(html).toContain('href="https://x.com/a"');
    expect(html).toContain('>https://x.com/a</a>.');
  });

  it('drops an unmatched closing bracket that belongs to the prose', () => {
    const html = render('(bkz: https://x.com/a).');
    expect(html).toContain('href="https://x.com/a"');
  });

  it('keeps balanced brackets inside the URL', () => {
    const html = render('https://en.wikipedia.org/wiki/X_(y)');
    expect(html).toContain('href="https://en.wikipedia.org/wiki/X_(y)"');
  });

  it('never links unsafe schemes or bare domains', () => {
    // Only http(s):// is linkified: javascript:/data: URLs and bare domains
    // like "kick.com" must stay inert text.
    expect(render('javascript:alert(1)')).not.toContain('<a ');
    expect(render('data:text/html,<script>alert(1)</script>')).not.toContain('<a ');
    expect(render('kick.com/artline')).not.toContain('<a ');
    expect(render('https://')).not.toContain('<a ');
  });

  it('escapes HTML in the surrounding text instead of rendering it', () => {
    const html = render('a <img src=x onerror=alert(1)> b https://x.com');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('href="https://x.com"');
  });
});