/**
 * Pure parser for inline markup tokens found in Panini Knowledge Studio static shards
 * (`<<sutra>>`, `[[1.1.1]]` / `[[८.१.१]]`, `<hl>`, `<w>`, `<qt>`, `<v>`, `<x>`, `<y>`, `<b>`, `<big>`, `<a>`)
 * plus safe Dhatu code extraction for Candrika cross-links.
 *
 * Zero DOM / `dangerouslySetInnerHTML` usage for strict XSS safety.
 */

export type SanskritSegment =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'sutraQuote'; readonly text: string }
  | { readonly kind: 'sutraRef'; readonly label: string; readonly sutraId: string }
  | { readonly kind: 'highlight'; readonly text: string }
  | { readonly kind: 'quote'; readonly text: string }
  | { readonly kind: 'varttika'; readonly text: string }
  | { readonly kind: 'citation'; readonly text: string }
  | { readonly kind: 'link'; readonly label: string; readonly href: string };

const DEVANAGARI_DIGITS: Readonly<Record<string, string>> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const SUTRA_ID_RE = /^[1-8]\.[1-4]\.[1-9][0-9]{0,2}$/;
const DHATU_CODE_RE = /\b\d{2}\.\d{4}\b/g;

// Ordered token matcher: anchors, varttika <!...!>, backtick quotes, paired inline tags, sutra brackets, stray tags, and <{...}> citations.
const TOKEN_RE =
  /(<a\b[^>]*href=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>)|(<!([\s\S]*?)!>)|(`([^`\n]+)`)|(<(hl|w|qt|v|x|y|b|big)>([\s\S]*?)<\/\9>)|(<<([^<>]+)>>)|(\[\[([^\[\]]+)\]\])|(<\/?(?:hl|w|qt|v|x|y|b|big|a)\b[^>]*>)|(<\{([^}\n]+)\}>)/gi;

export function toAsciiSutraDigits(raw: string): string {
  return raw
    .trim()
    .replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);
}

export function extractSutraIdFromBracket(raw: string): string | null {
  const ascii = toAsciiSutraDigits(raw);
  return SUTRA_ID_RE.test(ascii) ? ascii : null;
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  return /^https?:\/\//i.test(rawUrl.trim());
}

export function parseDhatuCodes(rawId: string | undefined): ReadonlyArray<string> {
  if (!rawId) return [];
  const matches = rawId.match(DHATU_CODE_RE);
  if (!matches) return [];
  return [...new Set(matches)];
}

export function parseSanskritMarkup(raw: string): ReadonlyArray<SanskritSegment> {
  if (!raw) return [];

  const segments: SanskritSegment[] = [];
  let lastIndex = 0;

  for (const match of raw.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      segments.push({ kind: 'text', text: raw.slice(lastIndex, idx) });
    }

    const fullMatch = match[0];
    const anchorHref = match[2];
    const anchorLabel = match[3];
    const varttikaBangInner = match[5];
    const backtickInner = match[7];
    const tagName = match[9]?.toLowerCase();
    const tagInner = match[10];
    const sutraQuoteInner = match[12];
    const bracketInner = match[14];
    const strayTag = match[15];
    const braceCitationInner = match[17];

    if (anchorHref !== undefined && anchorLabel !== undefined) {
      const cleanLabel = anchorLabel.replace(/<[^>]+>/g, '');
      if (isSafeExternalUrl(anchorHref)) {
        segments.push({ kind: 'link', label: cleanLabel, href: anchorHref.trim() });
      } else {
        segments.push({ kind: 'text', text: cleanLabel });
      }
    } else if (varttikaBangInner !== undefined) {
      segments.push({ kind: 'varttika', text: varttikaBangInner.trim() });
    } else if (backtickInner !== undefined) {
      segments.push({ kind: 'quote', text: backtickInner.trim() });
    } else if (tagName !== undefined && tagInner !== undefined) {
      const cleanInner = tagInner.replace(/<\/?(?:hl|w|qt|v|x|y|b|big|a)\b[^>]*>/gi, '');
      if (tagName === 'v') {
        segments.push({ kind: 'varttika', text: cleanInner });
      } else if (tagName === 'qt' || tagName === 'x' || tagName === 'y') {
        segments.push({ kind: 'quote', text: cleanInner });
      } else {
        segments.push({ kind: 'highlight', text: cleanInner });
      }
    } else if (sutraQuoteInner !== undefined) {
      segments.push({ kind: 'sutraQuote', text: sutraQuoteInner });
    } else if (bracketInner !== undefined) {
      const sutraId = extractSutraIdFromBracket(bracketInner);
      if (sutraId !== null) {
        segments.push({ kind: 'sutraRef', label: sutraId, sutraId });
      } else {
        segments.push({ kind: 'text', text: fullMatch });
      }
    } else if (strayTag !== undefined) {
      // Strip orphan markup tags rather than exposing raw XML brackets in the UI.
    } else if (braceCitationInner !== undefined) {
      const formatted = braceCitationInner.trim().replace(/^(SK|LSK|PB)(\d|[०-९])/, '$1 $2');
      segments.push({ kind: 'citation', text: formatted });
    }

    lastIndex = idx + fullMatch.length;
  }

  if (lastIndex < raw.length) {
    segments.push({ kind: 'text', text: raw.slice(lastIndex) });
  }

  return segments;
}
