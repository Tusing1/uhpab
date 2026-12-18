import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { FeaturesSection } from '@/components/home/FeaturesSection';
import PricingSection from '@/components/home/PricingSection';
import { ArrowRight, FilePenLine, GraduationCap, Lightbulb, SearchCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { BrandLogo } from '@/components/brand/BrandLogo';

const Index = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  useEffect(() => {
    if (user) {
      navigate('/dashboard');
    }
  }, [user, navigate]);

  return (
    <div className="study-surface min-h-screen text-foreground">
      <header className="sticky top-0 z-30 border-b bg-card">
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-2 px-3 sm:min-h-16 sm:px-6">
          <BrandLogo className="shrink-0 text-sm sm:text-base" markClassName="h-8 w-8" />
          <nav aria-label="Account" className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" className="whitespace-nowrap" asChild><Link to="/login">Sign in</Link></Button>
            <Button size="sm" className="hidden sm:inline-flex" asChild><Link to="/register">Start free</Link></Button>
          </nav>
        </div>
      </header>
      <main>
        <section className="relative isolate border-b bg-secondary/60">
          <div className="relative mx-auto max-w-6xl px-4 pb-40 pt-6 sm:px-6 sm:py-12 lg:py-16">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[url('/research-notebook.webp')] bg-[length:auto_165px] bg-bottom bg-no-repeat sm:bg-[length:48%_auto] sm:bg-right" />
            <div className="max-w-xl sm:w-[54%]">
              <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary"><GraduationCap size={19}/>Diploma research in Uganda</p>
              <h1 className="text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">UHPAB Study</h1>
              <p className="mt-3 text-base leading-6 text-muted-foreground sm:text-lg">Research help for nursing, midwifery and allied health students, from topic to defence.</p>
              <nav aria-label="Research tasks" className="mt-5 grid max-w-sm gap-2">
                {[
                  { label: 'Find a topic', to: '/research-topic-generator', icon: Lightbulb },
                  { label: 'Start my proposal', to: '/projects/new?type=proposal', icon: FilePenLine },
                  { label: 'Check a draft', to: '/document-analysis', icon: SearchCheck },
                ].map(({ label, to, icon: Icon }) => (
                  <Button key={to} asChild variant="outline" className="min-h-12 justify-start gap-3 border-primary/30 text-primary">
                    <Link to={to}><Icon aria-hidden="true" />{label}<ArrowRight className="ml-auto" aria-hidden="true" /></Link>
                  </Button>
                ))}
              </nav>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button asChild size="sm"><Link to="/register">Create free account</Link></Button>
                <Button asChild variant="ghost"><a href="#plans">View plans</a></Button>
              </div>
            </div>
          </div>
        </section>
        <FeaturesSection />
        <PricingSection />
      </main>

      <footer className="border-t bg-card py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 text-sm text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between">
          <p>&copy; {new Date().getFullYear()} UHPAB Study</p>
          <nav aria-label="Policies and notices" className="flex flex-wrap gap-x-5">
            <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-foreground hover:underline">Privacy notice</Link>
            <Link to="/terms" className="inline-flex min-h-11 items-center hover:text-foreground hover:underline">Terms of service</Link>
            <a href="/third-party-notices.txt" className="inline-flex min-h-11 items-center hover:text-foreground hover:underline">Open-source notices</a>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Index;
