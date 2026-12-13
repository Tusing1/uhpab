import { sectionGuidance } from '@/lib/sectionGuidance';
import type { UhpabWritingContext } from '@/lib/uhpabWritingEngine';

type Props = { context: UhpabWritingContext } | { guide: ReturnType<typeof sectionGuidance> };

export default function SectionExplanation(props: Props) {
  const guide = 'context' in props ? sectionGuidance(props.context) : props.guide;
  return (
    <details className="mb-4 border-b pb-3 text-sm">
      <summary className="cursor-pointer font-medium">What belongs in this section?</summary>
      <div className="mt-2 max-w-2xl space-y-2 border-l-2 border-primary/40 pl-3 leading-6 text-muted-foreground">
        {'context' in props && <p>{guide.purpose}</p>}
        {guide.tense && <p>{guide.tense}</p>}
        {guide.length && <p>Drafting guide · {guide.length}</p>}
        {guide.citationPolicy === 'evidence' && <p>Support factual claims with sources you have read.{'guide' in props && ' Use Insert citation while editing.'}</p>}
        {guide.citationPolicy === 'only-if-borrowed' && <p>Cite any ideas, definitions or methods you borrow.</p>}
        <p className="text-foreground"><strong>Before you move on</strong> · {guide.check}</p>
      </div>
    </details>
  );
}
