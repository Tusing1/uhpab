import React from "react";
import { Link, useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import { WorkspaceCountBadge, WorkspaceSectionHeader } from "@/components/workspace/WorkspaceWorkflow";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { studentPremiumPricing } from "@/data/pricing";
import { isSupabaseConfigured } from "@/lib/runtimeConfig";
import SchoolConnectionUnavailable from "@/components/school/SchoolConnectionUnavailable";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Download,
  FileCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  MessageSquareText,
  Presentation,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserCheck,
  Users,
} from "lucide-react";

const studentSteps = [
  {
    title: "Find your research title",
    text: "Use plain words. Mention the topic, people or place, and what you want to find out.",
    icon: Lightbulb,
    href: "/research-topic-generator",
    action: "Get title help",
  },
  {
    title: "Create your proposal",
    text: "Use the chosen title to create a proposal workspace with the correct UHPAB structure.",
    icon: FileText,
    href: "/projects/new?type=proposal",
    action: "Create proposal",
  },
  {
    title: "Prepare for proposal defence",
    text: "Turn your proposal into ten slides, review your study details, and practise with speaker notes.",
    icon: Presentation,
    href: "/defence-slides",
    action: "Prepare slides",
  },
  {
    title: "Start the full report",
    text: "Open a report workspace when you are ready to write findings, discussion, conclusion, and recommendations.",
    icon: BookOpen,
    href: "/projects/new?type=report",
    action: "Create report",
  },
  {
    title: "Follow each UHPAB section",
    text: "Open the guide and fill one section at a time so nothing important is missed.",
    icon: BookOpen,
    href: "/guidelines",
    action: "Open guide",
  },
  {
    title: "Check your document",
    text: "Find missing sections, formatting problems, and places that may need correction.",
    icon: SearchCheck,
    href: "/document-analysis",
    action: "Check document",
  },
  {
    title: "Improve the wording",
    text: "Make paragraphs clearer and more academic while keeping your meaning.",
    icon: MessageSquareText,
    href: "/content-improvement",
    action: "Improve writing",
  },
  {
    title: "Review and submit",
    text: "Read the final version, compare it with the UHPAB guide, then export or share as required.",
    icon: FileCheck,
    href: "/projects",
    action: "Open my work",
  },
];

const schoolSteps = [
  {
    title: "Open the school workspace",
    text: "Open the school workspace for candidates, cohorts, supervisors, assignments and submitted work.",
    icon: GraduationCap,
    href: "/school-dashboard",
    action: "Open workspace",
  },
  {
    title: "Create cohorts and invite codes",
    text: "Set the class, programme, academic year, capacity, and lead supervisor before registering candidates.",
    icon: Users,
    href: "/school-dashboard#create-cohort",
    action: "Create cohort",
  },
  {
    title: "Register candidates",
    text: "Add one candidate at a time or paste a class list with name, HTIN, email, phone, and topic.",
    icon: UserPlus,
    href: "/school-dashboard#candidate-registration",
    action: "Register candidates",
  },
  {
    title: "Check the candidate register",
    text: "Search candidates by HTIN, cohort, supervisor, account status, or topic readiness, then export the register.",
    icon: ClipboardCheck,
    href: "/school-dashboard#candidate-register",
    action: "Open register",
  },
  {
    title: "Assign supervisors and tasks",
    text: "Balance supervisor workload, then publish proposal or report tasks with section and due date.",
    icon: CalendarClock,
    href: "/school-dashboard#supervisor-workload",
    action: "Review workload",
  },
  {
    title: "Track submissions and exports",
    text: "Monitor submitted files, recorded marks and supervisor decisions, then export school records.",
    icon: Download,
    href: "/school-dashboard#assignments-submissions",
    action: "Track submissions",
  },
];

const supervisorSteps = [
  {
    title: "Open supervisor workspace",
    text: "See submissions awaiting review, unresolved comments and work ready for the school office.",
    icon: UserCheck,
    href: "/supervisor-dashboard",
    action: "Open review desk",
  },
  {
    title: "Check assigned students",
    text: "Search your candidates by name, HTIN, cohort, topic, stage, or correction status.",
    icon: Users,
    href: "/supervisor-students",
    action: "Open students",
  },
  {
    title: "Review latest submissions",
    text: "Open the latest submission and compare it with saved supervisor marks and comments.",
    icon: FileCheck,
    href: "/supervisor-students?review=pending",
    action: "Review queue",
  },
  {
    title: "Add correction comments",
    text: "Leave comments about a section, marking criterion, citation, source use or formatting.",
    icon: MessageSquareText,
    href: "/supervisor-students",
    action: "Comment on work",
  },
  {
    title: "Mark and decide",
    text: "Record awarded marks, strengths, required corrections, and a decision such as needs correction or ready for admin.",
    icon: ClipboardCheck,
    href: "/supervisor-students",
    action: "Open review form",
  },
  {
    title: "Export supervisor register",
    text: "Download your assigned-student register with latest submissions, decisions, marks, and open comments.",
    icon: Download,
    href: "/supervisor-dashboard",
    action: "Export records",
  },
];

const studentQuickTips = [
  "Save your work after finishing each section.",
  "Use short paragraphs and clear headings.",
  "Do not paste patient names or private clinical information.",
  "Ask your tutor before changing an approved title.",
];

const schoolQuickTips = [
  "Create the cohort before importing a class list.",
  "Verify HTIN or candidate numbers before sending invite codes.",
  "Assign every candidate to a supervisor early.",
  "Export the register after each major registration update.",
  "Do not store patient names or private clinical information in student topics.",
];

const supervisorQuickTips = [
  "Review submitted work before adding new correction comments.",
  "Keep comments specific to a section or marking-guide criterion.",
  "Use Needs correction only when the student has clear action items.",
  "Use Ready for admin when the supervisor review is complete.",
  "Do not include patient identifiers or private clinical details in comments.",
];

const roadmapTitle = (schoolAdmin: boolean, schoolSupervisor: boolean) => {
  if (schoolAdmin) return "School research administration roadmap";
  if (schoolSupervisor) return "Supervisor review roadmap";
  return "Your UHPAB research roadmap";
};

const roadmapDescription = (schoolAdmin: boolean, schoolSupervisor: boolean) => {
  if (schoolAdmin) {
    return "A practical path for registering candidates, organizing cohorts, assigning supervisors, and tracking submissions from the school workspace.";
  }
  if (schoolSupervisor) {
    return "A practical path for tracking assigned students, reviewing submissions, adding comments, and sending ready work back to the school office.";
  }
  return "Choose a title, prepare your proposal and review your final report.";
};

const GettingStarted = () => {
  const navigate = useNavigate();
  const { isPremium, isSchoolAdmin, isSchoolSupervisor, isSchoolStudent } = useAuth();
  const hasPremiumAccess = isPremium();
  const schoolAdmin = isSchoolAdmin();
  const schoolSupervisor = isSchoolSupervisor();
  const showPersonalUpgrade = !hasPremiumAccess && !schoolAdmin && !schoolSupervisor && !isSchoolStudent();
  const roadmapSteps = schoolAdmin ? schoolSteps : schoolSupervisor ? supervisorSteps : studentSteps;
  const quickTips = schoolAdmin ? schoolQuickTips : schoolSupervisor ? supervisorQuickTips : studentQuickTips;

  if (isSupabaseConfigured && (schoolAdmin || schoolSupervisor)) return <SchoolConnectionUnavailable />;

  return (
    <DashboardLayout>
      <WorkspacePage width="wide">
        <WorkspacePageHeader
          eyebrow="Start here"
          tone="success"
          icon={<HelpCircle size={14} />}
          title={roadmapTitle(schoolAdmin, schoolSupervisor)}
          description={roadmapDescription(schoolAdmin, schoolSupervisor)}
        />

        <section className="mt-5">
          <WorkspaceSectionHeader
            title="Research steps"
            actions={<WorkspaceCountBadge count={roadmapSteps.length} label="steps" />}
          />

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {roadmapSteps.map((step, index) => {
              const Icon = step.icon;
              return (
                <Link
                  key={step.title}
                  to={step.href}
                  className="group flex min-w-0 flex-col rounded-lg border bg-card p-4 shadow-sm transition-colors duration-200 motion-reduce:transition-none hover:border-primary/40 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-secondary text-primary">
                      <Icon size={20} />
                    </div>
                    <span className="text-xs font-medium tabular-nums text-muted-foreground">
                      Step {index + 1}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold leading-6">{step.title}</h3>
                  <p className="mt-1 flex-1 text-sm leading-5 text-muted-foreground">{step.text}</p>
                  <span className="mt-3 flex items-center justify-between gap-3 border-t pt-3 text-sm font-medium text-primary">
                    <span>{step.action}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className={`mt-8 grid gap-4 ${showPersonalUpgrade ? "lg:grid-cols-[0.8fr_1.2fr]" : ""}`}>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Quick safety tips</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {quickTips.map((tip) => (
                <div key={tip} className="flex gap-3 text-sm">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{tip}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {showPersonalUpgrade && (
            <Card className="overflow-hidden border-primary/20 bg-card">
              <div className="grid gap-0 md:grid-cols-[1fr_0.75fr]">
                <div className="p-6">
                  <div className="mb-3 flex items-center gap-2 text-primary">
                    <Sparkles size={18} />
                    <span className="text-sm font-semibold">Premium support</span>
                  </div>
                  <h2 className="text-xl font-semibold">Writing and document review</h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    Use Advanced Researcher to revise sections, check your document and download feedback.
                  </p>
                  <Button className="mt-4 gap-2" onClick={() => navigate("/premium")}>
                    See premium tools
                    <ArrowRight size={16} />
                  </Button>
                </div>
                <div className="bg-muted/50 p-6 text-foreground">
                  <p className="text-sm text-muted-foreground">Student plan</p>
                  <p className="mt-2 text-xl font-semibold text-primary">{studentPremiumPricing.monthly.amount}</p>
                  <p className="text-sm text-muted-foreground">per month, cancel anytime</p>
                  <div className="mt-5 space-y-2 text-sm text-foreground">
                    <p>Section-by-section writing help</p>
                    <p>Detailed document review</p>
                    <p>Exportable feedback reports</p>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </section>
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default GettingStarted;
