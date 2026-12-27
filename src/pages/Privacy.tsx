import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

import "@/components/home/public.css";
import { Button } from "@/components/ui/button";

const Privacy = () => (
  <main className="public-study public-policy min-h-screen px-3 py-5 sm:py-10">
    <article className="mx-auto max-w-3xl rounded-2xl border bg-card shadow-sm">
      <header>
        <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />UHPAB Study
        </Link>
        <h1>Privacy notice</h1>
        <p className="mt-2 text-sm">Last updated: 27 December 2026</p>
      </header>

      <div className="policy-text mt-7 space-y-7 leading-7">
        <section>
          <h2 className="text-lg font-semibold text-foreground">Student registration</h2>
          <p className="mt-1">
            Your profile includes your name, email, school, course, HTIN (your student ID) and any topic you provide.
            While you register, this tab can save these details, but not your password, as a draft.
            Successful registration clears the draft. On a shared device, clear site data if you leave the form unfinished.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Schools and supervision</h2>
          <p className="mt-1">
            School verifiers see the applicant’s email, position and institution details. Administrators see
            invitation and membership details, including names, emails, student HTINs and cohorts.
            Invitations expire after seven days. Joining updates your school and, for students, your registered HTIN.
          </p>
          <p className="mt-3">
            When you request supervision, your school can see the project title, assignment and review progress.
            Administrators can download a progress register with names, HTINs, project titles, deadlines and
            correction counts. Your assigned supervisor can read submitted copies and comments, not private drafts.
            Ending school access closes current assignments. Application, invitation, submission and review
            history are retained. Contact <Link className="text-primary underline" to="/feedback">support</Link> about incorrect records.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Research documents and results</h2>
          <p className="mt-1">
            <strong className="text-foreground">Structure checks.</strong> The checker saves a copy of the file and its result in this browser
            (IndexedDB), even when you sign in online. They do not sync to other devices. In-app deletion and automatic expiry
            are disabled. Copies can remain indefinitely, including after sign-out, unless the browser removes them.
            To remove them, back up your work first, then clear site data for UHPAB Study in browser settings.
            This also removes other local work and can sign you out. It does not delete your original file or cloud copies.
          </p>
          <p className="mt-3">
            <strong className="text-foreground">Private cloud reviews.</strong> Where private examiner reviews are enabled,
            the file and result are stored under your account. The cloud service sets a seven-day access period for
            records not marked to keep. Kept records have no scheduled expiry. Expiry does not guarantee immediate removal.
            In-app deletion is disabled. For help with a cloud removal request, use <Link className="text-primary underline" to="/feedback">Feedback and support</Link> without attaching the document.
          </p>
          <p className="mt-3">
            Online projects and chapter workspaces use account-protected cloud storage. Saved defence presentations and
            recovery drafts can remain in this browser and do not automatically sync to another device.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Your responsibility</h2>
          <p className="mt-1">
            Keep original research files in a secure location and download workspace backups
            regularly. Clearing browser data may remove locally stored work.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Sensitive information</h2>
          <p className="mt-1">
            Do not upload participant names, clinical identifiers, passwords, or confidential
            patient records. Use anonymized research material whenever possible.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-semibold text-foreground">Tester feedback</h2>
          <p className="mt-1">
            Reporting a problem is optional. You preview the description, any optional screenshot,
            and optional technical context before consenting to send. Reports are linked to your
            signed-in account and visible only to you and authorised platform support, not automatically
            to your school or supervisor. Technical context is limited to tool, app release, stage,
            a general error category, browser family and screen-size category. We do not automatically
            attach research, prompts, keys, page URLs, logs or browser storage. Common pasted secrets,
            email addresses and links are removed from descriptions; this cannot identify every
            private detail. Images are resized and re-encoded without original metadata, but visible
            names, writing and keys are not automatically redacted: crop them out first. Reports and
            attachments expire after 90 days and are removed by scheduled cleanup. Delete them earlier
            from Feedback and support. Support replies appear there; internal triage notes are not
            shown to testers. Reports are not sent to an AI service.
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

export default Privacy;
