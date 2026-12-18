import { ArrowLeft, FileCheck2 } from "lucide-react";
import { Link } from "react-router-dom";

import "@/components/home/public.css";
import { Button } from "@/components/ui/button";

const Terms = () => (
  <main className="public-study public-policy min-h-screen px-3 py-5 sm:py-10">
    <article className="mx-auto max-w-3xl rounded-2xl border bg-card shadow-sm">
      <header>
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline">
          <FileCheck2 className="h-5 w-5" aria-hidden="true" />UHPAB Study
        </Link>
        <h1>Terms of use</h1>
        <p className="mt-2 text-sm">Last updated: 27 July 2026</p>
      </header>

      <div className="policy-text mt-7 space-y-7 leading-7">
        <section>
          <h2 className="text-lg font-semibold text-foreground">Academic support</h2>
          <p className="mt-1">
            The app supports research planning, writing review, marking-guide preparation, and
            originality review. Its output is guidance and does not replace a supervisor, examiner,
            institutional review committee, or UHPAB decision.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Student responsibility</h2>
          <p className="mt-1">
            Students remain responsible for the accuracy of their work, the authenticity of their
            data, correct citations, ethical approval, and compliance with school requirements.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Originality results</h2>
          <p className="mt-1">
            The current originality checker identifies writing patterns for review. It is not a
            search of every published source or a substitute for an institutional similarity
            database.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Acceptable use</h2>
          <p className="mt-1">
            Do not use the service to fabricate research data, invent references, impersonate
            another student, or process confidential patient information.
          </p>
        </section>
      </div>

      <Button variant="outline" className="mt-8 gap-2" asChild>
        <Link to="/dashboard">
          <ArrowLeft className="h-4 w-4" />
          Return to dashboard
        </Link>
      </Button>
    </article>
  </main>
);

export default Terms;
