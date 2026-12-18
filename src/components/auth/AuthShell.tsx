import React from "react";
import "@/components/home/public.css";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, GraduationCap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { cn } from "@/lib/utils";

interface AuthShellProps {
  eyebrow: string;
  title: string;
  description: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  backTo?: string;
  backLabel?: string;
  contentClassName?: string;
  sideTitle?: string;
  sideDescription?: string;
  sideItems?: string[];
}

const defaultSideItems = [
  "UHPAB-aligned proposal and report workflow",
  "Marking-guide review before submission",
  "Writing improvement and originality checks",
];

export function AuthShell({
  eyebrow,
  title,
  description,
  icon,
  children,
  footer,
  backTo = "/",
  backLabel = "Back to home",
  contentClassName,
  sideTitle = "UHPAB research workspace",
  sideDescription = "Develop your proposal, write your report and review your work against the marking guide.",
  sideItems = defaultSideItems,
}: AuthShellProps) {
  return (
    <div className="public-study public-auth min-h-screen px-3 py-4 text-foreground sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] w-full max-w-5xl flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <BrandLogo title="UHPAB Study" subtitle="Academic writing workspace" />
          {backTo && (
            <Button variant="outline" size="sm" className="shrink-0 gap-2 whitespace-nowrap bg-card" asChild>
              <Link to={backTo}>
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">{backLabel}</span>
                <span className="sm:hidden">Back</span>
              </Link>
            </Button>
          )}
        </header>

        <main className="public-access grid flex-1 items-center gap-6 py-5 sm:py-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <aside className="access-intro hidden min-w-0 lg:block">
            <GraduationCap aria-hidden="true" className="mb-5 h-9 w-9" />
            <h2 className="text-2xl font-semibold leading-tight">{sideTitle}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{sideDescription}</p>
            <ul className="mt-5 space-y-3">
              {sideItems.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm leading-5">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </aside>

          <section className={cn("access-form mx-auto min-w-0 w-full max-w-lg border bg-card", contentClassName)}>
            <div className="access-heading mb-5">
              <div className="flex items-center gap-3">
                <div aria-hidden="true" className="access-icon flex h-11 w-11 shrink-0 items-center justify-center">
                  {icon || <GraduationCap className="h-6 w-6" />}
                </div>
                <div>
                  <p className="access-eyebrow">{eyebrow}</p>
                  <h1 className="text-2xl font-semibold leading-tight">{title}</h1>
                </div>
              </div>
              <p className="mt-3 text-sm leading-5 text-muted-foreground">{description}</p>
            </div>
            {children}
            {footer && <div className="mt-5 border-t pt-5">{footer}</div>}
          </section>
        </main>

        <footer className="pb-2 text-center text-xs text-muted-foreground">
          Copyright {new Date().getFullYear()} UHPAB Study. All rights reserved.
        </footer>
      </div>
    </div>
  );
}
