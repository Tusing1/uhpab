import type { academicProfile } from '@/lib/academicProfile';
import PersonalWritingProvider from './PersonalWritingProvider';

export default function AcademicProfile({ study }: { study: ReturnType<typeof academicProfile> }) {
  return <details className="mb-4 min-w-0 rounded-md border bg-background text-sm [.project-writing-shell:has([data-writing-focus=true])_&]:hidden">
    <summary className="cursor-pointer font-medium text-primary">Profile &amp; AI settings
      <span className="ml-2 hidden font-normal text-muted-foreground sm:inline-block">{study.objectives.length} objectives · {study.sources} linked sources</span>
    </summary>
    <div className="space-y-3 border-t p-3 [overflow-wrap:anywhere]">
      <dl className="grid gap-3 sm:grid-cols-2">{Object.entries(study.profile).filter(([,v])=>typeof v === 'string' && v).map(([key,v]) =>
        <div key={key}><dt className="font-medium capitalize">{key}</dt><dd className="text-muted-foreground">{v}</dd></div>)}</dl>
      <ol className="list-decimal space-y-1 pl-5">{study.objectives.map((o,i)=><li key={i}>{o}</li>)}</ol>
      {study.issues.length > 0 && <ul className="list-disc space-y-1 border-l-2 border-amber-500 pl-6">{study.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>}
      <PersonalWritingProvider />
    </div>
  </details>;
}
