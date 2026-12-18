import { ArrowRight, BookOpenCheck, FileText, MessageSquareText, SearchCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const features = [
  {
    icon: BookOpenCheck,
    title: 'Know what to write next',
    description: 'Follow UHPAB sections in order so your proposal or report does not feel like a blank page.',
    link: '/guidelines',
  },
  {
    icon: SearchCheck,
    title: 'Check structure and missing sections',
    description: 'Upload a draft to see which sections and formatting need attention. This check does not give a grade.',
    link: '/document-analysis',
  },
  {
    icon: MessageSquareText,
    title: 'Make paragraphs clearer',
    description: 'Improve your writing while keeping your own meaning and academic tone.',
    link: '/content-improvement',
  },
  {
    icon: FileText,
    title: 'Manage your projects',
    description: 'Create projects, track sections, and return to your research work without getting lost.',
    link: '/projects',
  },
];

export const FeaturesSection = () => {
  return (
    <section className="public-tools py-8 sm:py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 className="mb-6 text-2xl font-semibold">Research tools</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Link
                key={feature.title}
                to={feature.link}
                className="public-tool group min-w-0 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="public-tool-icon" aria-hidden="true">
                  <Icon size={22} />
                </div>
                <h3 className="text-base font-semibold leading-snug">{feature.title}</h3>
                <p className="text-sm leading-6 text-muted-foreground">{feature.description}</p>
                <span className="mt-auto inline-flex items-center gap-2 text-sm font-semibold text-primary group-hover:underline">
                  Open tool <ArrowRight size={15} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};
