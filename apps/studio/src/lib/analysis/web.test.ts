import { describe, expect, it } from 'vitest';
import { Seen, urlKey, urlsIn } from './web';

describe('the web addresses a research run has seen', () => {
  it('reads addresses out of text and out of a search answer, without the punctuation after them', () => {
    expect(urlsIn('See https://www.gov.uk/annual-accounts/penalties-for-late-filing. Also (https://example.com/a?b=1&c=2), or "https://x.org/y".'))
      .toEqual(['https://www.gov.uk/annual-accounts/penalties-for-late-filing', 'https://example.com/a?b=1&c=2', 'https://x.org/y']);
    // A search answer arrives as escaped JSON: the escapes are not part of an address.
    expect(urlsIn('{\\"url_citation\\":{\\"url\\":\\"https://www.gov.uk/a\\u0026b=1\\"}}')).toEqual(['https://www.gov.uk/a&b=1']);
    expect(urlsIn('no addresses here')).toEqual([]);
  });

  it('treats the same page written two ways as one, and a made-up path as another page', () => {
    expect(urlKey('https://www.GOV.uk/Annual-Accounts/?utm_source=x#top')).toBe('gov.uk/annual-accounts');
    expect(urlKey('https://gov.uk/annual-accounts')).toBe('gov.uk/annual-accounts');
    expect(urlKey('https://gov.uk/made-up-page')).not.toBe(urlKey('https://gov.uk/annual-accounts'));
    expect(urlKey('not a url')).toBeNull();
  });

  it('lets a source keep only the addresses the run saw', () => {
    const seen = new Seen();
    seen.note('{"url_citation":{"url":"https://www.gov.uk/annual-accounts/penalties-for-late-filing"}}');
    seen.add('https://www.fca.org.uk/news/press-releases/x');
    expect(seen.size).toBe(2);
    expect(seen.has('https://gov.uk/annual-accounts/penalties-for-late-filing/')).toBe(true);
    const seenSource = 'GOV.UK, 2025 — https://www.gov.uk/annual-accounts/penalties-for-late-filing';
    expect(seen.keepSeen(seenSource)).toBe(seenSource);
    expect(seen.keepSeen('Companies House fees (https://www.gov.uk/made-up-page), 2025')).toBe('Companies House fees, 2025');
    expect(seen.keepSeen('Only an address: https://invented.example.com/report')).toBe('Only an address');
    expect(seen.keepSeen('An annual report, no address')).toBe('An annual report, no address');
    expect(seen.keepSeen('')).toBe('');
  });
});
