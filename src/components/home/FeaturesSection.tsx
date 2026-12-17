import { BookOpenCheck, FileText, MessageSquareText, SearchCheck } from 'lucide-react';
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
    <section className="bg-card py-9 sm:py-12">
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <h2 className="mb-6 text-2xl font-semibold">Research tools</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <Link
                key={feature.title}
                to={feature.link}
                className="group flex min-w-0 flex-col border-t py-5 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="mb-4 text-primary">
                  <Icon size={22} />
                </div>
                <h3 className="text-lg font-semibold">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.description}</p>
                <span className="mt-auto pt-4 inline-flex text-sm font-medium text-primary group-hover:underline">
                  Open tool
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};
