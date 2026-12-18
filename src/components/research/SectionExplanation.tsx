import { sectionGuidance } from '@/lib/sectionGuidance';
import type { UhpabWritingContext } from '@/lib/uhpabWritingEngine';

type Props = { context: UhpabWritingContext } | { guide: ReturnType<typeof sectionGuidance> };

export default function SectionExplanation(props: Props) {
  const guide = 'context' in props ? sectionGuidance(props.context) : props.guide;
  return (
    <details className="mb-4 border-b pb-3 text-sm">
      <summary className="cursor-pointer py-1 font-medium">
        What belongs in this section?
        {guide.source && <span className="ml-2 inline-block text-xs font-semibold text-primary">{guide.source.label}</span>}
      </summary>
      <div className="mt-2 max-w-2xl space-y-2 border-l-2 border-primary/40 pl-3 leading-6 text-muted-foreground">
        {guide.source && <p className="text-foreground">
          <a className="font-semibold text-primary underline underline-offset-4" href={guide.source.href} target="_blank" rel="noopener noreferrer">
            {guide.source.label}<span className="sr-only"> (opens the guideline PDF in a new tab)</span>
          </a>{' · '}{guide.source.instruction}
        </p>}
        {guide.literatureOpening ? <p>Explain the outcome in the group you are studying. Cite what other scholars found. A shorter introduction is fine if it covers both points.</p> : <p>{guide.purpose}</p>}
        {guide.tense && <p>{guide.tense}</p>}
        {guide.length && <p>Drafting guide · {guide.length}</p>}
        {guide.literatureOpening && <details className="rounded-lg border bg-card px-3">
          <summary className="cursor-pointer py-2 font-semibold text-primary">See a Ugandan example</summary>
          <p className="mb-2 text-foreground">This chapter reviews literature on handwashing among mothers seeking delivery services. In the greater Kampala metropolitan area, 19.9% of the mothers surveyed wanted to wash their hands but could not (Kayiwa et al., 2022). The review follows the specific objectives of the study.</p>
          <p className="mb-3 text-xs leading-5">This example uses <a className="text-primary underline" href="https://pubmed.ncbi.nlm.nih.gov/32347736/" target="_blank" rel="noopener noreferrer">Kayiwa et al. (2022)</a>. Use your own topic and a finding you have checked. Keep detailed comparisons in 2.1.</p>
        </details>}
        {guide.citationPolicy === 'evidence' && <p>Drafting uses saved findings and can search for published studies. Check each citation against the original study. Save the section to keep its APA references.</p>}
        {guide.citationPolicy === 'only-if-borrowed' && <p>No citations are required by default. Cite any ideas, definitions or methods you borrow.</p>}
        <p className="text-foreground"><strong>Before you move on</strong> · {guide.check}</p>
      </div>
    </details>
  );
}
