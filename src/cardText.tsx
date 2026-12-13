import type { ReactNode } from 'react';

const CJK_RE = /[\u3000-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;

function getVisualWeight(text: string): number {
  let weight = 0;
  for (const ch of text) {
    weight += CJK_RE.test(ch) ? 1.75 : 1;
  }
  return weight;
}

/**
 * Estimates the widest unbroken word/token in `em` units so a single word
 * (e.g. long Indonesian/English word or unbroken kana/kanji compound)
 * scales down to fit on one line instead of breaking mid-word.
 */
function getMaxTokenEm(text: string): number {
  const tokens = text.split(/[\s/／・、。,\n\r]+/).filter(Boolean);
  let maxEm = 0;
  for (const token of tokens) {
    let em = 0;
    for (const ch of token) {
      em += CJK_RE.test(ch) ? 1.06 : 0.62;
    }
    if (em > maxEm) maxEm = em;
  }
  return maxEm;
}

/**
 * Computes the available inner text width of the flashcard based on viewport width.
 * Matches card container: px-4 sm:px-8 outer, max-w-[540px] card, px-6 md:px-10 inner.
 */
export function getCardInnerWidth(viewportWidth: number): number {
  const outerPad = viewportWidth >= 640 ? 64 : 32;
  const innerPad = viewportWidth >= 768 ? 80 : 48;
  const cardWidth = Math.min(viewportWidth - outerPad, 540);
  // Subtract a small 8px safety buffer for kerning/font-metric variance
  return Math.max(220, cardWidth - innerPad - 8);
}

export function getScaledFontSize(
  text: string,
  baseSize: number,
  role: 'front' | 'back',
  isRevealMode = false,
  viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 390,
): number {
  const lines = text.split('\n');
  const totalWeight = getVisualWeight(text);
  const extraLines = Math.max(0, lines.length - (role === 'front' ? 2 : 3));
  const effectiveWeight = totalWeight + extraLines * (role === 'front' ? 14 : 18);

  const threshold = role === 'front' ? (isRevealMode ? 14 : 16) : isRevealMode ? 34 : 42;
  const minSize = role === 'front' ? (isRevealMode ? 16 : 17) : isRevealMode ? 14 : 15;

  let scaled = baseSize;
  if (effectiveWeight > threshold) {
    const areaScale = Math.sqrt(threshold / effectiveWeight);
    scaled = Math.round(baseSize * areaScale);
  }

  // Ensure the longest unbroken word fits cleanly on a single line without mid-word breaks
  const maxTokenEm = getMaxTokenEm(text);
  if (maxTokenEm > 0) {
    const innerWidth = getCardInnerWidth(viewportWidth);
    const tokenFitSize = Math.floor(innerWidth / maxTokenEm);
    scaled = Math.min(scaled, tokenFitSize);
  }

  return Math.max(minSize, Math.min(baseSize, scaled));
}

export function renderCardText(text: string): ReactNode {
  const parts = text.split(/(（[^）]+）|\([^)]+\))/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (!part) return null;
    const isParen =
      (part.startsWith('（') && part.endsWith('）')) ||
      (part.startsWith('(') && part.endsWith(')'));
    if (isParen) {
      return (
        <span key={idx} className="inline-block max-w-full align-baseline">
          {part}
        </span>
      );
    }
    return part;
  });
}
