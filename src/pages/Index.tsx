import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { FeaturesSection } from '@/components/home/FeaturesSection';
import PricingSection from '@/components/home/PricingSection';
import { ArrowRight, GraduationCap } from 'lucide-react';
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
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <BrandLogo markClassName="h-8 w-8" />
          <nav aria-label="Account" className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" asChild><Link to="/login">Sign in</Link></Button>
            <Button size="sm" className="hidden sm:inline-flex" asChild><Link to="/register">Start free</Link></Button>
          </nav>
        </div>
      </header>
      <main>
        <section className="relative isolate border-b bg-secondary/60">
          <div className="relative mx-auto max-w-6xl px-5 pb-40 pt-9 sm:px-6 sm:py-16 lg:py-24">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[url('/research-notebook.webp')] bg-[length:auto_165px] bg-bottom bg-no-repeat sm:bg-[length:48%_auto] sm:bg-right" />
            <div className="max-w-xl sm:w-[54%]">
              <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary"><GraduationCap size={19}/>Diploma research in Uganda</p>
              <h1 className="text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">UHPAB Study</h1>
              <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">Plan your proposal, analyse your findings and prepare your report for defence. Built for nursing, midwifery and allied health students.</p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button asChild size="lg"><Link to="/register">Create free account <ArrowRight size={17}/></Link></Button>
                <Button asChild variant="ghost"><a href="#plans">View plans</a></Button>
              </div>
            </div>
          </div>
        </section>
        <FeaturesSection />
        <PricingSection />
      </main>

      <footer className="border-t bg-card py-8">
        <div className="container flex flex-col gap-3 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} UHPAB Study. All rights reserved.</p>
          <a href="/third-party-notices.txt" className="hover:text-foreground">Open-source notices</a>
          <p className="max-w-xl">
            Built to help Diploma Nursing and Midwifery students in Uganda create research proposals and reports with UHPAB guidance.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
