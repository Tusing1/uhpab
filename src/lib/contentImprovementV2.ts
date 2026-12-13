import type { ImprovementResult, ImprovementChange } from './contentImprovementEngine';
import type { ReviewToolHandoff } from './toolHandoff';

export function improveResearchContent(originalText: string, sourceContext?: ReviewToolHandoff | null): ImprovementResult {
  const changes: ImprovementChange[] = [];
  // Do not edit quotations, citations or data. Local rules are wording suggestions, not meaning verification.
  const protectedParts = /("[^"\n]*"|\u201c[^\u201d\n]*\u201d|\([^)]*\)|\b\d[\d.,/%:-]*\b)/g;
  const rules = [
    { pattern: /\bfindings shows\b/gi, replacement: 'findings show', reason: 'Plural subject and verb agreement.' },
    { pattern: /\bthis findings\b/gi, replacement: 'these findings', reason: 'Plural determiner agreement.' },
    { pattern: /\bdue to the fact that\b/gi, replacement: 'because', reason: 'Shortens a wordy explanation without adding a claim.' },
    { pattern: /\bin order to\b/gi, replacement: 'to', reason: 'Removes unnecessary words.' },
  ];
  const improvedText = originalText.split(protectedParts).map((part, index) => {
    if (index % 2) return part;
    return rules.reduce((text, rule) => text.replace(rule.pattern, match => {
      const after = /^[A-Z]/.test(match) ? rule.replacement[0].toUpperCase() + rule.replacement.slice(1) : rule.replacement;
      changes.push({ category: 'Clarity', before: match, after, reason: rule.reason });
      return after;
    }), part);
  }).join('');
  return { originalText, improvedText, changes, issues: [], sourceContext,
    comparisons: [{ index: 1, before: originalText, after: improvedText, changed: improvedText !== originalText }],
    warnings: ['Local wording suggestions only. Review facts, meaning and citations before accepting. No AI detector or academic quality assessment was run.',
      ...(changes.length ? [] : ['No supported wording changes were identified. Your original text is unchanged.'])],
  };
}
