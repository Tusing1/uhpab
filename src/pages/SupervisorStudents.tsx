import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ClipboardCheck,
  Download,
  FileCheck2,
  GraduationCap,
  Users,
} from "lucide-react";

import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Label } from '@/components/ui/label';
import { SupervisorStudentRecords } from '@/components/school/SupervisorStudentRecords';
import { WorkspacePagination } from '@/components/workspace/WorkspaceRecords';
import { schoolStudentStatusLabels, supervisorReviewSummary } from '@/lib/schoolWorkspacePresentation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import {
  WorkspaceInputField,
  WorkspaceEmptyState,
  WorkspaceSectionHeader,
} from "@/components/workspace/WorkspaceWorkflow";
import { useAuth } from "@/contexts/AuthContext";
import {
  exportSupervisorRegisterCsv,
  getLatestStudentSubmission,
  getSupervisorAssignedStudents,
  getSupervisorLatestReview,
  loadSchoolWorkspace,
  resolveSupervisorForUser,
  saveSchoolWorkspace,
  type SchoolStudentStatus,
  type SchoolWorkspaceState,
} from "@/lib/schoolWorkspaceStore";

const getSchoolIdentity = (schoolId?: string, schoolName?: string) => ({
  id: schoolId || "school1",
  name: schoolName || "Kampala Nursing School",
});

const SupervisorStudents = () => {
  const { user, school } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const pendingOnly = searchParams.get('review') === 'pending';
  const identity = getSchoolIdentity(user?.schoolId || school?.id, user?.schoolName || school?.name);
  const [workspace, setWorkspace] = useState<SchoolWorkspaceState>(() =>
    loadSchoolWorkspace(identity.id, identity.name)
  );
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | SchoolStudentStatus>("all");
  const [page, setPage] = useState(1);
  const pageSize = 20;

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

  const visibleStudents = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return assignedStudents.filter((student) => {
      if (pendingOnly && !supervisorReviewSummary(getSupervisorLatestReview(workspace, student.id, supervisorName), getLatestStudentSubmission(workspace, student.id)).pending) return false;
      if (statusFilter !== "all" && student.status !== statusFilter) return false;
      if (!normalized) return true;
      return [
        student.name,
        student.htin,
        student.cohort,
        student.programme,
        student.topic,
        student.currentStage,
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalized);
    });
  }, [assignedStudents, query, statusFilter, pendingOnly, workspace, supervisorName]);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visibleStudents.length / pageSize)));

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" className="[overflow-wrap:anywhere]">
        <WorkspacePageHeader
          eyebrow={workspace.schoolName}
          tone="neutral"
          icon={<Users size={14} />}
          title="Assigned students"
          description="Latest submissions, saved marks and open comments."
          actions={
            <>
              <Button className="gap-2" onClick={() => navigate("/supervisor-dashboard")}>
                Supervisor workspace
                <GraduationCap size={16} />
              </Button>
              <Button variant="outline" className="gap-2" onClick={() => exportSupervisorRegisterCsv(workspace, supervisorName)}>
                <Download size={16} />
                Export assigned register
              </Button>
            </>
          }
        />

        <section className="min-w-0 py-5">
          <WorkspaceSectionHeader
            title={pendingOnly ? "Awaiting supervisor review" : "Student register"}
            description={`${visibleStudents.length} of ${assignedStudents.length} assigned students`}
            icon={<ClipboardCheck size={18} />}
          />
          <div className="grid min-w-0 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_210px_190px]">
            <div className="min-w-0 sm:col-span-2 lg:col-span-1">
              <WorkspaceInputField id="supervisor-student-search" label="Search assigned students"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setPage(1); }}
                placeholder="Name, HTIN, cohort, topic or stage"
              />
            </div>
            <div className="grid gap-2"><Label htmlFor="supervisor-review-filter">Review queue</Label>
              <Select value={pendingOnly ? 'pending' : 'all'} onValueChange={value => { const next = new URLSearchParams(searchParams); if (value === 'pending') next.set('review', 'pending'); else next.delete('review'); setSearchParams(next); setPage(1); }}>
                <SelectTrigger id="supervisor-review-filter" className="min-h-11 border-input"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All assigned students</SelectItem><SelectItem value="pending">Awaiting review</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="grid gap-2"><Label htmlFor="supervisor-status-filter">Student status</Label>
            <Select value={statusFilter} onValueChange={(value) => { setStatusFilter(value as "all" | SchoolStudentStatus); setPage(1); }}>
              <SelectTrigger id="supervisor-status-filter" className="min-h-11 border-input">
                <SelectValue placeholder="Filter status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {Object.entries(schoolStudentStatusLabels).map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            </div>
          </div>

          {visibleStudents.length > 0 && <div className="mt-5 min-w-0"><SupervisorStudentRecords id="assigned-student-records" students={visibleStudents.slice((currentPage - 1) * pageSize, currentPage * pageSize)} workspace={workspace} supervisorName={supervisorName}/><WorkspacePagination page={currentPage} total={visibleStudents.length} pageSize={pageSize} onPageChange={setPage} resultsId="assigned-student-records" noun="students" singularNoun="student"/></div>}

          {visibleStudents.length === 0 && (
            <WorkspaceEmptyState
              className="mt-5"
              icon={<FileCheck2 size={20} />}
              title={assignedStudents.length ? 'No student matches these filters' : 'No assigned students yet'}
              description={assignedStudents.length ? 'Clear the filters to return to the assigned list.' : 'The school office must assign students to this supervisor.'}
              actions={
                assignedStudents.length > 0 && <Button variant="outline" onClick={() => { setQuery(""); setStatusFilter("all"); const next = new URLSearchParams(searchParams); next.delete('review'); setSearchParams(next); setPage(1); }}>
                  Clear filters
                </Button>
              }
            />
          )}
        </section>
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default SupervisorStudents;
