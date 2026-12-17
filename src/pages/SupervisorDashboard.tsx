import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ClipboardCheck,
  Download,
  FileCheck2,
  GraduationCap,
  MessageSquareText,
  Search,
  Users,
} from "lucide-react";

import DashboardLayout from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SupervisorStudentRecords } from '@/components/school/SupervisorStudentRecords';
import { supervisorReviewSummary } from '@/lib/schoolWorkspacePresentation';
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import {
  WorkspaceEmptyState,
  WorkspaceMetric,
  WorkspaceSectionHeader,
  WorkspaceStatusNote,
} from "@/components/workspace/WorkspaceWorkflow";
import { useAuth } from "@/contexts/AuthContext";
import {
  exportSupervisorRegisterCsv,
  getLatestStudentSubmission,
  getSupervisorAssignedStudents,
  getSupervisorComments,
  getSupervisorLatestReview,
  loadSchoolWorkspace,
  resolveSupervisorForUser,
  saveSchoolWorkspace,
  type SchoolWorkspaceState,
} from "@/lib/schoolWorkspaceStore";

const getSchoolIdentity = (schoolId?: string, schoolName?: string) => ({
  id: schoolId || "school1",
  name: schoolName || "Kampala Nursing School",
});

const SupervisorDashboard = () => {
  const { user, school } = useAuth();
  const navigate = useNavigate();
  const identity = getSchoolIdentity(user?.schoolId || school?.id, user?.schoolName || school?.name);
  const [workspace, setWorkspace] = useState<SchoolWorkspaceState>(() =>
    loadSchoolWorkspace(identity.id, identity.name)
  );

  useEffect(() => {
    const nextIdentity = getSchoolIdentity(user?.schoolId || school?.id, user?.schoolName || school?.name);
    const nextWorkspace = loadSchoolWorkspace(nextIdentity.id, nextIdentity.name);
    saveSchoolWorkspace(nextWorkspace);
    setWorkspace(nextWorkspace);
  }, [school?.id, school?.name, user?.schoolId, user?.schoolName]);

  const supervisor = resolveSupervisorForUser(workspace, user);
  const supervisorName = supervisor?.name || user?.supervisorName || user?.name || "Supervisor";
  const assignedStudents = useMemo(
    () => getSupervisorAssignedStudents(workspace, supervisorName),
    [supervisorName, workspace]
  );

  const queue = useMemo(
    () =>
      assignedStudents
        .map((student) => {
          const submission = getLatestStudentSubmission(workspace, student.id);
          const review = getSupervisorLatestReview(workspace, student.id, supervisorName);
          const comments = getSupervisorComments(workspace, student.id, supervisorName).filter((comment) => !comment.resolved);
          return { student, submission, review, comments };
        })
        .sort((a, b) => (b.submission?.submittedAt || b.student.lastActivity).localeCompare(a.submission?.submittedAt || a.student.lastActivity)),
    [assignedStudents, supervisorName, workspace]
  );

  const pendingReviews = queue.filter((item) => supervisorReviewSummary(item.review, item.submission).pending);
  const needsCorrection = assignedStudents.filter((student) => student.status === "needs-correction");
  const readyForAdmin = queue.filter((item) => supervisorReviewSummary(item.review, item.submission).current && (item.review?.decision === "ready-for-admin" || item.review?.decision === "approved"));
  const followUp = queue.filter(({ student, comments }) => student.status === "needs-correction" || comments.length > 0);
  const openComments = queue.reduce((sum, item) => sum + item.comments.length, 0);
  const handleExport = () => {
    exportSupervisorRegisterCsv(workspace, supervisorName);
  };

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" className="[overflow-wrap:anywhere]">
        <WorkspacePageHeader
          eyebrow={workspace.schoolName}
          tone="neutral"
          icon={<GraduationCap size={14} />}
          title="Supervisor workspace"
          description={`${supervisorName} • ${openComments} open ${openComments === 1 ? "comment" : "comments"}`}
          actions={
            <>
              <Button className="gap-2" onClick={() => navigate("/supervisor-students?review=pending")}>
                <ClipboardCheck size={16} />Review pending work ({pendingReviews.length})
              </Button>
              <Button variant="outline" className="gap-2" onClick={() => navigate('/supervisor-students')}><Users size={16}/>Assigned students</Button>
              <Button variant="outline" className="gap-2" onClick={handleExport}>
                <Download size={16} />
                Export register
              </Button>
            </>
          }
        />

        {!supervisor && (
          <WorkspaceStatusNote
            className="mt-6"
            tone="warning"
            icon={<Search size={18} />}
            title="Supervisor profile not matched"
            description="This account is logged in as a supervisor, but its email/name does not match a supervisor in the school workspace yet."
          />
        )}

        <section className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <WorkspaceMetric label="Assigned students" value={assignedStudents.length} detail="Current caseload" tone="info" />
          <WorkspaceMetric label="Pending reviews" value={pendingReviews.length} detail="Latest work awaiting a decision" tone={pendingReviews.length ? "warning" : "success"} />
          <WorkspaceMetric label="Needs correction" value={needsCorrection.length} detail="Students requiring follow-up" tone={needsCorrection.length ? "warning" : "success"} />
          <WorkspaceMetric label="Ready for school office" value={readyForAdmin.length} detail="Latest work cleared" tone="neutral" />
        </section>

        <section className="mt-6 min-w-0 border-t py-6">
            <WorkspaceSectionHeader
              title="Awaiting supervisor review"
              description="Latest submissions awaiting a decision, newest first."
              icon={<FileCheck2 size={18} />}
              actions={<Badge variant="outline" className="bg-card">{pendingReviews.length} pending</Badge>}
            />
            <div className="space-y-3">
              {pendingReviews.length > 0 && <SupervisorStudentRecords id="supervisor-pending-records" students={pendingReviews.slice(0,6).map(item => item.student)} workspace={workspace} supervisorName={supervisorName}/>}
              {pendingReviews.length > 6 && <Button asChild variant="outline" className="min-h-11 gap-2"><Link to="/supervisor-students?review=pending"><ClipboardCheck size={16}/>View all awaiting review</Link></Button>}
              {pendingReviews.length === 0 && (
                <WorkspaceEmptyState
                  icon={<Users size={20} />}
                  title={assignedStudents.length ? 'No submissions awaiting review' : 'No assigned students yet'}
                  description={assignedStudents.length ? 'Open assigned students to see existing decisions and comments.' : 'The school office must assign students to this supervisor.'}
                />
              )}
            </div>
        </section>

          <section className="border-t py-5">
            <WorkspaceSectionHeader
              title="Supervisor follow-up"
              description={`Students with open comments or corrections (${followUp.length})`}
              icon={<MessageSquareText size={18} />}
            />
            {followUp.length ? (
              <ul className="divide-y border-y">
                {followUp.slice(0, 6).map(({ student, comments }) => (
                  <li key={student.id}>
                    <Link to={`/supervisor-students/${student.id}`} className="flex min-h-11 flex-wrap items-center gap-2 py-3 text-sm hover:bg-muted focus-visible:outline-ring">
                      <span className="font-semibold text-primary">{student.name}</span>
                      <span className="mr-auto text-muted-foreground">{student.htin}</span>
                      {student.status === "needs-correction" && <Badge variant="outline" className="border-warning/25 bg-warning-muted text-warning-foreground">Needs correction</Badge>}
                      {!!comments.length && <span>{comments.length} open {comments.length === 1 ? "comment" : "comments"}</span>}
                      <ArrowRight size={16} aria-hidden="true" className="text-primary" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No open comments or corrections.</p>}
            <Button asChild variant="outline" className="mt-4 min-h-11 gap-2"><Link to="/supervisor-students"><Users size={16}/>Open assigned students</Link></Button>
          </section>
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default SupervisorDashboard;
