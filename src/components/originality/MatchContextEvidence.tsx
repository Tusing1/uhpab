import { citationEvidenceLabel, quotationEvidenceLabel, type MatchContextEvidence as Evidence } from '@/lib/originalityMatchEvidence';

export function MatchContextEvidence({ evidence }: { evidence: Evidence }) {
  return <div className="space-y-1 border-l-2 border-border pl-3 text-sm leading-6">
    <p>{quotationEvidenceLabel(evidence.quotation)}</p>
    <p>{citationEvidenceLabel(evidence)}</p>
    {evidence.citationCues.map(cue => <p key={`${cue.segmentIndex}:${cue.start}`} className="break-words text-muted-foreground">{cue.pageNumber !== null ? `PDF page ${cue.pageNumber}: ` : ''}<q>{cue.text}</q></p>)}
  </div>;
}
