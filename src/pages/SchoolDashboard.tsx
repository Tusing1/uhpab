import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  Copy,
  Download,
  FileCheck2,
  GraduationCap,
  ListChecks,
  UserCheck,
  Plus,
  School,
  Search,
  Send,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import {
  SavedWorkCard,
  WorkspaceEmptyState,
  WorkspaceMetric,
  WorkspaceSectionHeader,
  WorkspaceInputField,
} from "@/components/workspace/WorkspaceWorkflow";
import { WorkspaceRecords, WorkspacePagination } from '@/components/workspace/WorkspaceRecords';
import { useAuth } from "@/contexts/AuthContext";
import {
  assignStudentSupervisor,
  createAssignment,
  createCohort,
  createSchoolInviteCode,
  createSupervisorProfile,
  exportCandidateRegisterCsv,
  exportSchoolSummaryCsv,
  importCandidates,
  loadSchoolWorkspace,
  parseCandidateImport,
  registerCandidate,
  saveSchoolWorkspace,
  type SchoolAccountStatus,
  type SchoolAssignment,
  type SchoolStudentStatus,
  type SchoolWorkspaceState,
} from "@/lib/schoolWorkspaceStore";

const statusMeta: Record<SchoolStudentStatus, { label: string; className: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  ready: {
    label: "Ready",
    className: "border-success/25 bg-success-muted text-success-foreground",
    tone: "success",
  },
  "on-track": {
    label: "On track",
    className: "border-primary/25 bg-primary/5 text-primary",
    tone: "success",
  },
  "needs-correction": {
    label: "Needs correction",
    className: "border-warning/25 bg-warning-muted text-warning-foreground",
    tone: "warning",
  },
  "not-submitted": {
    label: "Not submitted",
    className: "border-destructive/25 bg-muted text-foreground",
    tone: "danger",
  },
};

const assignmentStatusMeta: Record<SchoolAssignment["status"], { label: string; className: string }> = {
  open: { label: "Open", className: "border-primary/25 bg-primary/5 text-primary" },
  "closing-soon": { label: "Closing soon", className: "border-warning/25 bg-warning-muted text-warning-foreground" },
  closed: { label: "Closed", className: "border-border bg-muted text-foreground" },
};

const accountStatusMeta: Record<SchoolAccountStatus, { label: string; className: string }> = {
  active: { label: "Active", className: "border-success/25 bg-success-muted text-success-foreground" },
  invited: { label: "Invited", className: "border-primary/25 bg-primary/5 text-primary" },
  blocked: { label: "Blocked", className: "border-destructive/25 bg-muted text-foreground" },
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not set";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
};

const formatActivity = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  const days = Math.max(0, Math.round((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24)));
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
};

const average = (values: number[]) => {
  const valid = values.filter((value) => Number.isFinite(value));
  if (!valid.length) return 0;
  return Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length);
};

const todayInputValue = () => {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date.toISOString().slice(0, 10);
};

const currentYear = () => String(new Date().getFullYear());

const getInitialSchoolIdentity = (schoolId?: string, schoolName?: string) => ({
  id: schoolId || "demo-school",
  name: schoolName || "UHPAB Demo Health Training School",
});

const SchoolDashboard = () => {
  const { user, school, isSchoolAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const identity = getInitialSchoolIdentity(user?.schoolId || school?.id, user?.schoolName || school?.name);
  const [workspace, setWorkspace] = useState<SchoolWorkspaceState>(() =>
    loadSchoolWorkspace(identity.id, identity.name)
  );
  const [selectedCohort, setSelectedCohort] = useState("All cohorts");
  const firstCohort = workspace.cohorts[0];
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [candidateHtin, setCandidateHtin] = useState("");
  const [candidateTopic, setCandidateTopic] = useState("");
  const [candidateCohort, setCandidateCohort] = useState(firstCohort?.name || "");
  const [candidateProgramme, setCandidateProgramme] = useState(firstCohort?.programme || "");
  const [candidateSupervisor, setCandidateSupervisor] = useState(workspace.supervisors[0]?.name || "Not assigned");
  const [bulkCandidateText, setBulkCandidateText] = useState("");
  const [candidateSearch, setCandidateSearch] = useState("");
  const [accountFilter, setAccountFilter] = useState<"all" | SchoolAccountStatus | "profile-pending">("all");
  const [registerPage, setRegisterPage] = useState(1);
  const registerPageSize = 20;
  const [cohortName, setCohortName] = useState("");
  const [cohortProgramme, setCohortProgramme] = useState("Diploma in Nursing");
  const [cohortAcademicYear, setCohortAcademicYear] = useState(currentYear);
  const [cohortIntake, setCohortIntake] = useState("January intake");
  const [cohortCapacity, setCohortCapacity] = useState("60");
  const [cohortLead, setCohortLead] = useState(workspace.supervisors[0]?.name || "Research coordinator");
  const [assignmentTitle, setAssignmentTitle] = useState("Submit corrected marking-guide report");
  const [assignmentSection, setAssignmentSection] = useState("Full report");
  const [assignmentType, setAssignmentType] = useState<"proposal" | "report">("report");
  const [assignmentDueDate, setAssignmentDueDate] = useState(todayInputValue);
  const [supervisorName, setSupervisorName] = useState("");
  const [supervisorEmail, setSupervisorEmail] = useState("");
  const [supervisorPhone, setSupervisorPhone] = useState("");
  const [supervisorDepartment, setSupervisorDepartment] = useState("Research supervision");
  const [supervisorAvailability, setSupervisorAvailability] = useState<"available" | "limited">("available");
  const [reassignStudentId, setReassignStudentId] = useState(workspace.students[0]?.id || "");
  const [reassignSupervisor, setReassignSupervisor] = useState(workspace.students[0]?.supervisor || "Not assigned");

  useEffect(() => {
    const nextIdentity = getInitialSchoolIdentity(user?.schoolId || school?.id, user?.schoolName || school?.name);
    setWorkspace(loadSchoolWorkspace(nextIdentity.id, nextIdentity.name));
  }, [school?.id, school?.name, user?.schoolId, user?.schoolName]);

  useEffect(() => {
    if (!location.hash) return;
    const section = document.getElementById(location.hash.slice(1));
    section?.scrollIntoView({ block: "start" });
  }, [location.hash]);

  useEffect(() => {
    if (workspace.cohorts.length === 0) return;
    const currentCandidateCohort = workspace.cohorts.find((cohort) => cohort.name === candidateCohort);
    if (!currentCandidateCohort) {
      const nextCohort = workspace.cohorts[0];
      setCandidateCohort(nextCohort.name);
      setCandidateProgramme(nextCohort.programme);
      setCohortLead(nextCohort.supervisorLead);
    }
  }, [candidateCohort, workspace.cohorts]);

  useEffect(() => {
    if (workspace.students.length && !workspace.students.some((student) => student.id === reassignStudentId)) {
      setReassignStudentId(workspace.students[0].id);
    }
    if (reassignSupervisor !== "Not assigned" && workspace.supervisors.length && !workspace.supervisors.some((supervisor) => supervisor.name === reassignSupervisor)) {
      setReassignSupervisor(workspace.supervisors[0].name);
    }
  }, [reassignStudentId, reassignSupervisor, workspace.students, workspace.supervisors]);

  const cohorts = useMemo(
    () => ["All cohorts", ...workspace.cohorts.map((cohort) => cohort.name)],
    [workspace.cohorts]
  );

  const visibleCohorts = useMemo(
    () =>
      selectedCohort === "All cohorts"
        ? workspace.cohorts
        : workspace.cohorts.filter((cohort) => cohort.name === selectedCohort),
    [selectedCohort, workspace.cohorts]
  );

  const visibleStudents = useMemo(
    () =>
      selectedCohort === "All cohorts"
        ? workspace.students
        : workspace.students.filter((student) => student.cohort === selectedCohort),
    [selectedCohort, workspace.students]
  );

  const visibleSubmissions = useMemo(() => {
    const visibleIds = new Set(visibleStudents.map((student) => student.id));
    return workspace.submissions
      .filter((submission) => visibleIds.has(submission.studentId))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  }, [visibleStudents, workspace.submissions]);

  const visibleRegister = useMemo(() => {
    const normalizedQuery = candidateSearch.trim().toLowerCase();
    return visibleStudents.filter((student) => {
      if (accountFilter !== "all") {
        if (accountFilter === "profile-pending" && student.registrationStatus !== "profile-pending") return false;
        if (accountFilter !== "profile-pending" && student.accountStatus !== accountFilter) return false;
      }
      if (!normalizedQuery) return true;

      return [
        student.name,
        student.email,
        student.phone,
        student.htin,
        student.candidateNumber,
        student.cohort,
        student.programme,
        student.topic,
        student.supervisor,
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [accountFilter, candidateSearch, visibleStudents]);
  const currentRegisterPage = Math.min(registerPage, Math.max(1, Math.ceil(visibleRegister.length / registerPageSize)));

  const metrics = useMemo(() => {
    const submittedStudentIds = new Set(workspace.submissions.map((submission) => submission.studentId));
    const submitted = visibleStudents.filter((student) => submittedStudentIds.has(student.id)).length;
    const needsCorrection = visibleStudents.filter((student) => student.status === "needs-correction").length;
    const ready = visibleStudents.filter((student) => student.status === "ready").length;
    const activeAccounts = visibleStudents.filter((student) => student.accountStatus === "active").length;
    const invitedAccounts = visibleStudents.filter((student) => student.accountStatus === "invited").length;
    const pendingProfiles = visibleStudents.filter((student) => student.registrationStatus === "profile-pending").length;
    const noSupervisor = visibleStudents.filter((student) => !student.supervisor || student.supervisor === "Not assigned").length;
    const averageMark = average(visibleStudents.filter((student) => student.markingScore > 0).map((student) => student.markingScore));
    const originalityAttention = average(visibleStudents.map((student) => student.originalityAttention));
    const cohortCapacity = visibleCohorts.reduce((sum, cohort) => sum + cohort.capacity, 0);
    const capacityUsed = visibleStudents.length;

    return {
      submitted,
      needsCorrection,
      ready,
      activeAccounts,
      invitedAccounts,
      pendingProfiles,
      noSupervisor,
      averageMark,
      originalityAttention,
      cohortCapacity,
      capacityUsed,
      capacityRate: cohortCapacity ? Math.round((capacityUsed / cohortCapacity) * 100) : 0,
      submissionRate: visibleStudents.length ? Math.round((submitted / visibleStudents.length) * 100) : 0,
    };
  }, [visibleCohorts, visibleStudents, workspace.submissions]);

  const persistWorkspace = (nextWorkspace: SchoolWorkspaceState) => {
    setWorkspace(nextWorkspace);
    saveSchoolWorkspace(nextWorkspace);
  };

  const selectedInviteCode =
    selectedCohort === "All cohorts"
      ? createSchoolInviteCode(workspace.schoolId, "All cohorts")
      : workspace.cohorts.find((cohort) => cohort.name === selectedCohort)?.registrationCode ||
        createSchoolInviteCode(workspace.schoolId, selectedCohort);

  const handleRegisterCandidate = () => {
    if (!candidateName.trim() || !candidateHtin.trim() || !candidateCohort) {
      toast.error("Add candidate name, HTIN/candidate number, and cohort");
      return;
    }

    if (workspace.students.some((student) => student.htin.toLowerCase() === candidateHtin.trim().toLowerCase())) {
      toast.error("A candidate with this HTIN is already registered");
      return;
    }

    const nextWorkspace = registerCandidate(workspace, {
      name: candidateName,
      email: candidateEmail,
      phone: candidatePhone,
      htin: candidateHtin,
      cohort: candidateCohort,
      programme: candidateProgramme,
      topic: candidateTopic,
      supervisor: candidateSupervisor,
    });

    persistWorkspace(nextWorkspace);
    toast.success("Candidate registered", {
      description: `${candidateName.trim()} was added to ${candidateCohort}.`,
    });
    setCandidateName("");
    setCandidateEmail("");
    setCandidatePhone("");
    setCandidateHtin("");
    setCandidateTopic("");
  };

  const handleBulkImport = () => {
    if (!bulkCandidateText.trim()) {
      toast.error("Paste candidate lines before importing");
      return;
    }

    const candidates = parseCandidateImport(bulkCandidateText, {
      cohort: candidateCohort,
      programme: candidateProgramme,
      supervisor: candidateSupervisor,
    });
    const result = importCandidates(workspace, candidates);
    persistWorkspace(result.workspace);
    toast.success(`${result.added} candidates imported`, {
      description: result.skipped ? `${result.skipped} duplicate or incomplete lines skipped.` : "Candidate register updated.",
    });
    if (result.added > 0) setBulkCandidateText("");
  };

  const handleCreateCohort = () => {
    if (!cohortName.trim() || !cohortProgramme.trim()) {
      toast.error("Add cohort name and programme");
      return;
    }

    if (workspace.cohorts.some((cohort) => cohort.name.toLowerCase() === cohortName.trim().toLowerCase())) {
      toast.error("This cohort already exists");
      return;
    }

    const nextWorkspace = createCohort(workspace, {
      name: cohortName,
      programme: cohortProgramme,
      academicYear: cohortAcademicYear,
      intake: cohortIntake,
      capacity: Number(cohortCapacity),
      supervisorLead: cohortLead,
    });
    persistWorkspace(nextWorkspace);
    toast.success("Cohort created", {
      description: `${cohortName.trim()} is ready for candidate registration.`,
    });
    setCohortName("");
  };

  const handleCreateAssignment = () => {
    if (!assignmentTitle.trim()) {
      toast.error("Add an assignment title first");
      return;
    }

    const nextWorkspace = createAssignment(workspace, {
      title: assignmentTitle.trim(),
      documentType: assignmentType,
      section: assignmentSection,
      cohort: selectedCohort,
      dueDate: assignmentDueDate,
    });
    persistWorkspace(nextWorkspace);
    toast.success("Assignment created", {
      description: `${assignmentTitle.trim()} assigned to ${selectedCohort}.`,
    });
    setAssignmentTitle("");
  };

  const handleCreateSupervisor = () => {
    if (!supervisorName.trim() || !supervisorEmail.trim()) {
      toast.error("Add supervisor name and email");
      return;
    }

    if (
      workspace.supervisors.some(
        (supervisor) =>
          supervisor.email.toLowerCase() === supervisorEmail.trim().toLowerCase() ||
          supervisor.name.toLowerCase() === supervisorName.trim().toLowerCase()
      )
    ) {
      toast.error("This supervisor is already registered");
      return;
    }

    const nextWorkspace = createSupervisorProfile(workspace, {
      name: supervisorName,
      email: supervisorEmail,
      phone: supervisorPhone,
      department: supervisorDepartment,
      available: supervisorAvailability === "available",
    });
    persistWorkspace(nextWorkspace);
    toast.success("Supervisor added", {
      description: `${supervisorName.trim()} can now be assigned to candidates.`,
    });
    setSupervisorName("");
    setSupervisorEmail("");
    setSupervisorPhone("");
    setSupervisorDepartment("Research supervision");
    setSupervisorAvailability("available");
  };

  const assignmentCandidate = workspace.students.find(student => student.id === reassignStudentId);
  const selectAssignmentCandidate = (id: string) => {
    setReassignStudentId(id);
    const current = workspace.students.find(student => student.id === id)?.supervisor;
    setReassignSupervisor(workspace.supervisors.find(item => item.name === current)?.name || "Not assigned");
  };

  const handleAssignSupervisor = () => {
    if (!reassignStudentId || !reassignSupervisor) {
      toast.error("Choose a candidate and supervisor");
      return;
    }

    const student = workspace.students.find((item) => item.id === reassignStudentId);
    const nextWorkspace = assignStudentSupervisor(workspace, reassignStudentId, reassignSupervisor);
    persistWorkspace(nextWorkspace);
    toast.success("Supervisor assignment updated", {
      description: student ? (reassignSupervisor === "Not assigned" ? `Supervisor removed for ${student.name}.` : `${student.name} assigned to ${reassignSupervisor}.`) : undefined,
    });
  };

  const handleExportSummary = () => {
    exportSchoolSummaryCsv(workspace, selectedCohort);
  };

  const handleExportRegister = () => {
    exportCandidateRegisterCsv(workspace, selectedCohort);
  };

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(selectedInviteCode);
    toast.success("School invite code copied", {
      description: selectedInviteCode,
    });
  };

  const studentName = (studentId: string) =>
    workspace.students.find((student) => student.id === studentId)?.name || "Student";

  const assignmentName = (assignmentId: string) =>
    workspace.assignments.find((assignment) => assignment.id === assignmentId)?.title || "Assignment";

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" className="[overflow-wrap:anywhere] [&_.grid>*]:min-w-0 [&_[role=combobox]]:h-auto [&_[role=combobox]]:whitespace-normal [&_[role=combobox]]:text-left space-y-5 [&_input]:min-h-11 [&_input]:border-input [&_textarea]:border-input [&_[role=combobox]]:min-h-11 [&_[role=combobox]]:border-input [&_button]:h-auto [&_button]:min-h-11 [&_button]:min-w-0 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:py-2">
        <WorkspacePageHeader
          eyebrow="School administration"
          tone="neutral"
          icon={<School size={14} />}
          title="School workspace"
          description="Candidate registration, cohorts, supervisors and submitted work."
          actions={
            <>
              <Button className="gap-2" onClick={() => document.getElementById("candidate-registration")?.scrollIntoView({ block: 'start' })}>
                <UserPlus size={16} />
                Register candidate
              </Button>
              <Button variant="outline" className="gap-2 bg-card" onClick={handleCopyInvite}>
                <Copy size={16} />
                Copy invite code
              </Button>
              <Button variant="outline" className="gap-2 bg-card" onClick={handleExportRegister}>
                <Download size={16} />
                Export register
              </Button>
            </>
          }
          aside={
            <>
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-info-muted text-info">
                  <GraduationCap size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold">{workspace.schoolName}</h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {isSchoolAdmin() ? "Admin view" : "School workspace preview"} - {selectedCohort}
                  </p>
                </div>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                <WorkspaceMetric label="Candidates" value={visibleStudents.length} detail="In current view" tone="info" />
                <WorkspaceMetric label="Invited" value={metrics.invitedAccounts} detail="Need account activation" tone={metrics.invitedAccounts ? "warning" : "success"} />
                <WorkspaceMetric label="Needs correction" value={metrics.needsCorrection} detail="Require follow-up" tone={metrics.needsCorrection ? "warning" : "success"} />
              </div>
            </>
          }
        />
        <nav aria-label="School work areas" className="grid grid-cols-2 gap-1 border-b pb-3 sm:flex sm:flex-wrap">
          {[['candidate-register','Candidate register'],['candidate-registration','Registration'],['create-cohort','Cohorts'],['supervisor-workload','Supervisors'],['assignments-submissions','Submitted work'],['create-assignment','Assignments']].map(([id,label]) => <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{label}</a>)}
        </nav>

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <SchoolWorkflowCard
            title="Candidate registration"
            detail={`${metrics.activeAccounts} active accounts, ${metrics.pendingProfiles} profiles pending`}
            icon={<UserPlus className="h-5 w-5" />}
            tone={metrics.pendingProfiles ? "warning" : "success"}
          />
          <SchoolWorkflowCard
            title="Cohort capacity"
            detail={`${metrics.capacityUsed}/${metrics.cohortCapacity || "unlimited"} seats used`}
            icon={<Users className="h-5 w-5" />}
            tone={metrics.capacityRate > 90 ? "warning" : "info"}
          />
          <SchoolWorkflowCard
            title="Supervisor coverage"
            detail={metrics.noSupervisor ? `${metrics.noSupervisor} candidates unassigned` : "All candidates have supervisors"}
            icon={<UserCheck className="h-5 w-5" />}
            tone={metrics.noSupervisor ? "warning" : "success"}
          />
          <SchoolWorkflowCard
            title="Submission progress"
            detail={`${metrics.submissionRate}% submitted, ${metrics.ready} ready`}
            icon={<ClipboardCheck className="h-5 w-5" />}
            tone={metrics.submissionRate >= 70 ? "success" : "warning"}
          />
        </section>

        <section className="grid gap-5 lg:grid-cols-[1.12fr_0.88fr]">
          <section id="candidate-registration" aria-label="Candidate registration" className="min-w-0 scroll-mt-24 border-t py-6">
            <WorkspaceSectionHeader
              title="Register candidates"
              description="Register one candidate or import a class list."
              icon={<UserPlus size={18} />}
            />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="candidate-name">Candidate name</Label>
                <Input
                  id="candidate-name"
                  value={candidateName}
                  onChange={(event) => setCandidateName(event.target.value)}
                  placeholder="Example: Achen Caroline"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="candidate-htin">HTIN / candidate number</Label>
                <Input
                  id="candidate-htin"
                  value={candidateHtin}
                  onChange={(event) => setCandidateHtin(event.target.value)}
                  placeholder="Example: UHPAB/24/DN/082"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="candidate-email">Email</Label>
                <Input
                  id="candidate-email"
                  type="email"
                  value={candidateEmail}
                  onChange={(event) => setCandidateEmail(event.target.value)}
                  placeholder="student@example.edu"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="candidate-phone">Phone</Label>
                <Input
                  id="candidate-phone"
                  value={candidatePhone}
                  onChange={(event) => setCandidatePhone(event.target.value)}
                  placeholder="+256 ..."
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="candidate-cohort">Cohort</Label>
                <Select
                  value={candidateCohort}
                  onValueChange={(value) => {
                    const cohort = workspace.cohorts.find((item) => item.name === value);
                    setCandidateCohort(value);
                    if (cohort) {
                      setCandidateProgramme(cohort.programme);
                      setCandidateSupervisor(cohort.supervisorLead);
                    }
                  }}
                >
                  <SelectTrigger id="candidate-cohort">
                    <SelectValue placeholder="Choose cohort" />
                  </SelectTrigger>
                  <SelectContent>
                    {workspace.cohorts.map((cohort) => (
                      <SelectItem key={cohort.id} value={cohort.name}>{cohort.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="candidate-supervisor">Supervisor</Label>
                <Select value={candidateSupervisor} onValueChange={setCandidateSupervisor}>
                  <SelectTrigger id="candidate-supervisor">
                    <SelectValue placeholder="Choose supervisor" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Not assigned">Not assigned</SelectItem>
                    {workspace.supervisors.map((supervisor) => (
                      <SelectItem key={supervisor.id} value={supervisor.name}>{supervisor.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 md:col-span-2">
                <Label htmlFor="candidate-topic">Research topic</Label>
                <Input
                  id="candidate-topic"
                  value={candidateTopic}
                  onChange={(event) => setCandidateTopic(event.target.value)}
                  placeholder="Optional at registration. Student can complete later."
                />
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Button className="gap-2" onClick={handleRegisterCandidate}>
                <UserPlus size={16} />
                Add candidate
              </Button>
              <Button variant="outline" className="gap-2" onClick={handleCopyInvite}>
                <Send size={16} />
                Copy invite for {candidateCohort || "cohort"}
              </Button>
            </div>

            <div className="mt-6 rounded-lg border bg-muted/30 p-4">
              <div className="flex items-start gap-3">
                <Upload className="mt-0.5 h-5 w-5 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Bulk import class list</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    Paste one candidate per line: name, HTIN, email, phone, topic.
                  </p>
                </div>
              </div>
              <Label htmlFor="bulk-candidates" className="mt-3 block">Candidate class list</Label>
              <Textarea id="bulk-candidates"
                value={bulkCandidateText}
                onChange={(event) => setBulkCandidateText(event.target.value)}
                className="mt-3 min-h-28 bg-card"
                placeholder={"Achen Caroline, UHPAB/24/DN/082, caroline@example.edu, +256 700 111 222, Palliative care uptake\nKusiima Nicholas, UHPAB/24/DN/014, nicholas@example.edu"}
              />
              <div className="mt-3 flex justify-end">
                <Button variant="outline" className="gap-2 bg-card" onClick={handleBulkImport}>
                  <Upload size={16} />
                  Import candidates
                </Button>
              </div>
            </div>
          </section>

          <section id="create-cohort" aria-label="Create cohort" className="min-w-0 scroll-mt-24 border-t py-6">
            <WorkspaceSectionHeader
              title="Create cohort"
              description="Prepare a class/intake before registering candidates into it."
              icon={<Users size={18} />}
            />
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="cohort-name">Cohort name</Label>
                <Input
                  id="cohort-name"
                  value={cohortName}
                  onChange={(event) => setCohortName(event.target.value)}
                  placeholder="Example: Diploma Nursing - Year 3"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="cohort-programme">Programme</Label>
                <Input
                  id="cohort-programme"
                  value={cohortProgramme}
                  onChange={(event) => setCohortProgramme(event.target.value)}
                  placeholder="Diploma in Nursing"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="cohort-year">Academic year</Label>
                  <Input id="cohort-year" value={cohortAcademicYear} onChange={(event) => setCohortAcademicYear(event.target.value)} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="cohort-capacity">Seats</Label>
                  <Input id="cohort-capacity" type="number" min="1" value={cohortCapacity} onChange={(event) => setCohortCapacity(event.target.value)} />
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="cohort-intake">Intake</Label>
                <Input id="cohort-intake" value={cohortIntake} onChange={(event) => setCohortIntake(event.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="cohort-lead">Lead supervisor</Label>
                <Select value={cohortLead} onValueChange={setCohortLead}>
                  <SelectTrigger id="cohort-lead">
                    <SelectValue placeholder="Choose lead" />
                  </SelectTrigger>
                  <SelectContent>
                    {workspace.supervisors.map((supervisor) => (
                      <SelectItem key={supervisor.id} value={supervisor.name}>{supervisor.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button className="gap-2" onClick={handleCreateCohort}>
                <Plus size={16} />
                Create cohort
              </Button>
            </div>
          </section>
        </section>

        <section>
          <section id="candidate-register" aria-label="Candidate register" className="min-w-0 scroll-mt-24 border-t py-6">
            <WorkspaceSectionHeader
              title="Candidate register"
              description="Manage candidates, account status, HTIN, cohort, supervisor, and research topic readiness."
              icon={<ClipboardCheck size={18} />}
              actions={
                <Button variant="outline" className="gap-2 bg-card" onClick={handleExportRegister}>
                  <Download size={15} />
                  Export register
                </Button>
              }
            />
            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_220px_180px]">
                <WorkspaceInputField id="candidate-search" label="Search candidates"
                  value={candidateSearch}
                  onChange={(event) => { setCandidateSearch(event.target.value); setRegisterPage(1); }}
                  placeholder="Search candidate, HTIN, supervisor, topic, cohort"
                />
              <div className="grid gap-2"><Label htmlFor="register-cohort-filter">Cohort</Label><Select value={selectedCohort} onValueChange={value => { setSelectedCohort(value); setRegisterPage(1); }}><SelectTrigger id="register-cohort-filter" className="min-h-11 border-input"><SelectValue/></SelectTrigger><SelectContent>{cohorts.map(cohort => <SelectItem key={cohort} value={cohort}>{cohort}</SelectItem>)}</SelectContent></Select></div>
              <div className="grid gap-2"><Label htmlFor="candidate-account-filter">Account status</Label>
              <Select value={accountFilter} onValueChange={(value) => { setAccountFilter(value as typeof accountFilter); setRegisterPage(1); }}>
                <SelectTrigger id="candidate-account-filter" className="min-h-11 border-input">
                  <SelectValue placeholder="Filter accounts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active accounts</SelectItem>
                  <SelectItem value="invited">Invited accounts</SelectItem>
                  <SelectItem value="profile-pending">Profile pending</SelectItem>
                  <SelectItem value="blocked">Blocked</SelectItem>
                </SelectContent>
              </Select>
              </div>
            </div>

            {visibleRegister.length > 0 && <div className="mt-5 min-w-0">
              <WorkspaceRecords id="candidate-register-records" wide label="School candidate register" records={visibleRegister.slice((currentRegisterPage - 1) * registerPageSize, currentRegisterPage * registerPageSize)} recordKey={student => student.id} columns={[
                { key: 'candidate', label: 'Candidate', className: 'xl:w-[21%]', render: student => <div className="space-y-2"><p className="font-semibold">{student.name}</p><p className="text-sm text-muted-foreground">{student.htin}</p><p className="text-xs text-muted-foreground">Candidate: {student.candidateNumber}</p></div> },
                { key: 'contact', label: 'Contact', className: 'xl:w-[18%]', render: student => <div className="space-y-2"><p>{student.email || 'No email recorded'}</p><p className="text-sm text-muted-foreground">{student.phone || 'No phone recorded'}</p></div> },
                { key: 'cohort', label: 'Cohort and programme', className: 'xl:w-[18%]', render: student => <div className="space-y-2"><p>{student.cohort}</p><p className="text-sm text-muted-foreground">{student.programme}</p></div> },
                { key: 'supervisor', label: 'Supervisor', className: 'xl:w-[15%]', render: student => (
                  <div>
                    <p>{student.supervisor || "Not assigned"}</p>
                    <Button variant="link" className="gap-1 px-0" aria-label={`Assign supervisor for ${student.name}`}
                      onClick={() => {
                        selectAssignmentCandidate(student.id);
                        document.getElementById("reassign-supervisor")?.focus();
                      }}>
                      <UserCheck size={15} />
                      {student.supervisor && student.supervisor !== "Not assigned" ? "Change" : "Assign"}
                    </Button>
                  </div>
                ) },
                { key: 'research', label: 'Research status', className: 'xl:w-[18%]', render: student => <div className="space-y-2"><Badge variant="outline" className={`${statusMeta[student.status].className} whitespace-normal`}>{statusMeta[student.status].label}</Badge><p className="text-sm leading-6">{student.topic || 'Topic pending'}</p></div> },
                { key: 'account', label: 'Local account record', className: 'xl:w-[10%]', render: student => <div className="space-y-2"><Badge variant="outline" className={`${accountStatusMeta[student.accountStatus].className} whitespace-normal`}>{accountStatusMeta[student.accountStatus].label}</Badge>{student.registrationStatus === 'profile-pending' && <p className="text-sm text-muted-foreground">Profile pending</p>}</div> },
              ]}/>
              <WorkspacePagination page={currentRegisterPage} total={visibleRegister.length} pageSize={registerPageSize} onPageChange={setRegisterPage} resultsId="candidate-register-records" noun="candidates" singularNoun="candidate"/>
            </div>}

            {visibleRegister.length === 0 && (
              <WorkspaceEmptyState
                className="mt-5"
                icon={<Search size={20} />}
                title="No candidate matches this view"
                description="Change the search or status filter to return to the full register."
                actions={
                  <Button variant="outline" onClick={() => { setCandidateSearch(""); setAccountFilter("all"); setRegisterPage(1); }}>
                    Clear filters
                  </Button>
                }
              />
            )}
          </section>
        </section>

        <section className="grid gap-5 xl:grid-cols-[0.96fr_1.04fr]">
          <section id="cohorts-invites" aria-label="Cohorts and invite records" className="min-w-0 scroll-mt-24 border-t py-6">
            <WorkspaceSectionHeader
              title="Cohorts and invite codes"
              description="Track class capacity and share the right registration code."
              icon={<Users size={18} />}
            />
            <div className="flex flex-wrap gap-2">
              {cohorts.map((cohort) => (
                <Button
                  key={cohort}
                  type="button"
                  variant={selectedCohort === cohort ? "default" : "outline"}
                  size="sm"
                  className="gap-2"
                  onClick={() => { setSelectedCohort(cohort); setRegisterPage(1); }}
                >
                  {cohort}
                </Button>
              ))}
            </div>
            <div className="mt-5 space-y-3">
              {visibleCohorts.map((cohort) => {
                const count = workspace.students.filter((student) => student.cohort === cohort.name).length;
                const capacityPercent = cohort.capacity ? Math.round((count / cohort.capacity) * 100) : 0;
                return (
                  <SavedWorkCard
                    key={cohort.id}
                    title={cohort.name}
                    meta={`${cohort.programme} - ${cohort.intake} - ${cohort.academicYear}`}
                    status={<Badge variant="outline" className="border-primary/25 bg-primary/5 text-primary">{cohort.status}</Badge>}
                    summary={
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span>{count}/{cohort.capacity} candidates</span>
                          <span>Lead: {cohort.supervisorLead}</span>
                        </div>
                        <Progress value={capacityPercent} className="mt-2 h-2" />
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="bg-card">Code: {cohort.registrationCode}</Badge>
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2 bg-card"
                            onClick={() => {
                              void navigator.clipboard.writeText(cohort.registrationCode);
                              toast.success("Cohort invite code copied", { description: cohort.registrationCode });
                            }}
                          >
                            <Copy size={14} />
                            Copy
                          </Button>
                        </div>
                      </div>
                    }
                  />
                );
              })}
            </div>
          </section>

          <section id="supervisor-workload" aria-label="Supervisors" className="min-w-0 scroll-mt-24 border-t py-6">
            <WorkspaceSectionHeader
              title="Supervisor workload"
              description="See who is available and where candidates are already assigned."
              icon={<UserCheck size={18} />}
            />
            <div className="grid gap-3 md:grid-cols-2">
              {workspace.supervisors.map((supervisor) => {
                const assignedCount = workspace.students.filter((student) => student.supervisor === supervisor.name).length || supervisor.assignedCount;
                const reviewCount = workspace.supervisorReviews.filter((review) => review.supervisorName === supervisor.name).length;
                const openComments = workspace.supervisorComments.filter(
                  (comment) => comment.supervisorName === supervisor.name && !comment.resolved
                ).length;
                return (
                  <div key={supervisor.id} className="rounded-lg border bg-card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{supervisor.name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{supervisor.department}</p>
                      </div>
                      <Badge variant="outline" className={supervisor.available ? "border-success/25 bg-success-muted text-success-foreground" : "border-warning/25 bg-warning-muted text-warning-foreground"}>
                        {supervisor.available ? "Available" : "Limited"}
                      </Badge>
                    </div>
                    <div className="mt-4 grid gap-2 text-sm">
                      <p className="break-words text-muted-foreground">{supervisor.email}</p>
                      <p className="text-muted-foreground">{supervisor.phone}</p>
                      <p className="font-medium">{assignedCount} candidates assigned</p>
                      <p className="text-xs text-muted-foreground">{reviewCount} reviews saved - {openComments} open comments</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 grid gap-5">
              <div className="rounded-lg border bg-muted/30 p-4">
                <div className="mb-4 flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-primary" />
                  <p className="font-semibold">Add supervisor</p>
                </div>
                <div className="grid gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor="supervisor-name">Name</Label>
                    <Input id="supervisor-name" value={supervisorName} onChange={(event) => setSupervisorName(event.target.value)} placeholder="Example: Sr. Atim" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="supervisor-email">Email</Label>
                    <Input id="supervisor-email" type="email" value={supervisorEmail} onChange={(event) => setSupervisorEmail(event.target.value)} placeholder="supervisor@school.edu" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor="supervisor-phone">Phone</Label>
                      <Input id="supervisor-phone" value={supervisorPhone} onChange={(event) => setSupervisorPhone(event.target.value)} placeholder="+256 ..." />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="supervisor-department">Department</Label>
                      <Input id="supervisor-department" value={supervisorDepartment} onChange={(event) => setSupervisorDepartment(event.target.value)} />
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="supervisor-availability">Availability</Label>
                    <Select value={supervisorAvailability} onValueChange={(value) => setSupervisorAvailability(value as "available" | "limited")}>
                      <SelectTrigger id="supervisor-availability">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="available">Available</SelectItem>
                        <SelectItem value="limited">Limited</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button className="gap-2" onClick={handleCreateSupervisor}>
                    <UserPlus size={16} />
                    Add supervisor
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/30 p-4">
                <div className="mb-4 flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-primary" />
                  <p className="font-semibold">Assign candidate</p>
                </div>
                <div className="grid gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor="reassign-candidate">Candidate</Label>
                    <Select value={reassignStudentId} onValueChange={selectAssignmentCandidate}>
                      <SelectTrigger id="reassign-candidate">
                        <SelectValue placeholder="Choose candidate" />
                      </SelectTrigger>
                      <SelectContent>
                        {workspace.students.map((student) => (
                          <SelectItem key={student.id} value={student.id}>{student.name} - {student.htin}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="reassign-supervisor">Supervisor</Label>
                    <Select value={reassignSupervisor} onValueChange={setReassignSupervisor}>
                      <SelectTrigger id="reassign-supervisor" className="scroll-mt-40" aria-describedby="current-supervisor">
                        <SelectValue placeholder="Choose supervisor" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Not assigned">Not assigned</SelectItem>
                        {workspace.supervisors.map((supervisor) => (
                          <SelectItem key={supervisor.id} value={supervisor.name}>{supervisor.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <p id="current-supervisor" className="text-sm text-muted-foreground" aria-live="polite">
                    Current supervisor: <strong className="text-foreground">{assignmentCandidate?.supervisor || "Not assigned"}</strong>
                  </p>
                  <Button className="gap-2" disabled={!assignmentCandidate || reassignSupervisor === (assignmentCandidate.supervisor || "Not assigned")} onClick={handleAssignSupervisor}>
                    <UserCheck size={16} />
                    {reassignSupervisor === "Not assigned" ? "Remove supervisor" : "Assign supervisor"}
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </section>

        <section className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section id="create-assignment" aria-label="Create assignment" className="min-w-0 scroll-mt-24 border-t py-6">
            <WorkspaceSectionHeader
              title="Create assignment"
              description={`${visibleStudents.length} ${visibleStudents.length === 1 ? "candidate" : "candidates"} in the selected cohort view.`}
              actions={
                <div className="grid min-w-0 flex-1 gap-2">
                  <Label htmlFor="assignment-cohort">Recipient cohort (also filters register)</Label>
                  <Select value={selectedCohort} onValueChange={value => { setSelectedCohort(value); setRegisterPage(1); }}>
                    <SelectTrigger id="assignment-cohort"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {cohorts.map(cohort => <SelectItem key={cohort} value={cohort}>{cohort}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              }
              icon={<CalendarClock size={18} />}
            />
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="assignment-title">Assignment title</Label>
                <Input
                  id="assignment-title"
                  value={assignmentTitle}
                  onChange={(event) => setAssignmentTitle(event.target.value)}
                  placeholder="Example: Upload corrected chapter three"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="assignment-type">Document type</Label>
                  <Select value={assignmentType} onValueChange={(value) => setAssignmentType(value as "proposal" | "report")}>
                    <SelectTrigger id="assignment-type">
                      <SelectValue placeholder="Choose type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="proposal">Research proposal</SelectItem>
                      <SelectItem value="report">Final report</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="assignment-section">Section</Label>
                  <Select value={assignmentSection} onValueChange={setAssignmentSection}>
                    <SelectTrigger id="assignment-section">
                      <SelectValue placeholder="Choose section" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Full report">Full report</SelectItem>
                      <SelectItem value="Preliminary pages">Preliminary pages</SelectItem>
                      <SelectItem value="Chapter one">Chapter one</SelectItem>
                      <SelectItem value="Chapter two">Chapter two</SelectItem>
                      <SelectItem value="Chapter three">Chapter three</SelectItem>
                      <SelectItem value="Results and discussion">Results and discussion</SelectItem>
                      <SelectItem value="References and appendices">References and appendices</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="assignment-due">Due date</Label>
                <Input
                  id="assignment-due"
                  type="date"
                  value={assignmentDueDate}
                  onChange={(event) => setAssignmentDueDate(event.target.value)}
                />
              </div>
              <Button className="gap-2" onClick={handleCreateAssignment}>
                <ListChecks size={16} />
                Assign to {selectedCohort}
              </Button>
            </div>
          </section>

          <section id="assignments-submissions" aria-label="Assignments and submitted work" className="min-w-0 scroll-mt-24 border-t py-6">
            <WorkspaceSectionHeader
              title="Assignments and submissions"
              description="Open tasks, completion progress, and latest submitted files."
              icon={<FileCheck2 size={18} />}
              actions={
                <Button variant="outline" className="gap-2 bg-card" onClick={handleExportSummary}>
                  <Download size={15} />
                  Export summary
                </Button>
              }
            />
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
              <div className="space-y-3">
                <h3 className="font-semibold">All assignments ({workspace.assignments.length})</h3>
                {!workspace.assignments.length && <p className="text-sm text-muted-foreground">No assignments yet.</p>}
                {workspace.assignments.map((assignment) => {
                  const progress = assignment.assignedCount
                    ? Math.round((assignment.submittedCount / assignment.assignedCount) * 100)
                    : 0;
                  const meta = assignmentStatusMeta[assignment.status];
                  return (
                    <SavedWorkCard
                      key={assignment.id}
                      title={assignment.title}
                      meta={`${assignment.cohort} - due ${formatDate(assignment.dueDate)}`}
                      status={<Badge variant="outline" className={meta.className}>{meta.label}</Badge>}
                      summary={
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span>{assignment.section}</span>
                            <span>{assignment.submittedCount}/{assignment.assignedCount} submitted</span>
                          </div>
                          <Progress aria-label={`Submission progress for ${assignment.title}`} value={progress} className="mt-2 h-2" />
                        </div>
                      }
                    />
                  );
                })}
              </div>
              <div className="space-y-3">
                <h3 className="font-semibold">Latest submissions: {selectedCohort}</h3>
                {visibleSubmissions.slice(0, 5).map((submission) => {
                  const meta = statusMeta[submission.status];
                  return (
                    <SavedWorkCard
                      key={submission.id}
                      title={submission.fileName}
                      meta={`${studentName(submission.studentId)} - ${formatActivity(submission.submittedAt)}`}
                      status={<Badge variant="outline" className={meta.className}>{meta.label}</Badge>}
                      summary={
                        <div className="grid gap-3">
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">Assignment</p>
                            <p className="text-sm text-foreground">{assignmentName(submission.assignmentId)}</p>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm text-foreground">
                              {submission.markingAwarded}/{submission.markingTotal} recorded marks
                            </p>
                            <Button size="sm" variant="outline" className="gap-2 bg-card" onClick={() => navigate("/projects?view=archive")}>
                              My review archive
                              <ArrowRight size={14} />
                            </Button>
                          </div>
                        </div>
                      }
                    />
                  );
                })}
                {visibleSubmissions.length === 0 && (
                  <WorkspaceEmptyState
                    icon={<FileCheck2 size={20} />}
                    title="No submissions yet"
                    description="Submitted student documents for this cohort will appear here."
                  />
                )}
              </div>
            </div>
          </section>
        </section>

      </WorkspacePage>
    </DashboardLayout>
  );
};

const SchoolWorkflowCard = ({
  title,
  detail,
  icon,
  tone,
}: {
  title: string;
  detail: string;
  icon: React.ReactNode;
  tone: "info" | "success" | "warning";
}) => {
  const toneClasses = {
    info: "border-primary/25 bg-primary/5 text-primary",
    success: "border-success/25 bg-success-muted text-success-foreground",
    warning: "border-warning/25 bg-warning-muted text-warning-foreground",
  }[tone];

  return (
    <Card className="min-w-0 rounded-lg border bg-card p-3 shadow-none">
      <div className="flex items-start gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border ${toneClasses}`}>
          {icon}
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">{detail}</p>
        </div>
      </div>
    </Card>
  );
};

export default SchoolDashboard;
