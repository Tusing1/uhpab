import { Link } from 'react-router-dom';
import { FileSearch } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WorkspaceRecords } from '@/components/workspace/WorkspaceRecords';
import { getLatestStudentSubmission, getSupervisorComments, getSupervisorLatestReview, type SchoolStudentRecord, type SchoolWorkspaceState } from '@/lib/schoolWorkspaceStore';
import { schoolStudentStatusLabels, supervisorReviewSummary } from '@/lib/schoolWorkspacePresentation';

export function SupervisorStudentRecords({ students, workspace, supervisorName, id }: {
  students: SchoolStudentRecord[];
  workspace: SchoolWorkspaceState;
  supervisorName: string;
  id: string;
}) {
  const records = students.map(student => {
    const submission = getLatestStudentSubmission(workspace, student.id);
    const review = getSupervisorLatestReview(workspace, student.id, supervisorName);
    return { student, submission, summary: supervisorReviewSummary(review, submission), comments: getSupervisorComments(workspace, student.id, supervisorName).filter(comment => !comment.resolved).length };
  });
  return <WorkspaceRecords id={id} label="Assigned student reviews" records={records} recordKey={record => record.student.id} columns={[
    {
      key: 'student', label: 'Student and study', className: 'md:w-[32%]',
      render: ({ student }) => (
        <div className="space-y-1.5 [overflow-wrap:anywhere]">
          <Link to={`/supervisor-students/${student.id}`} className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
            {student.name}
          </Link>
          <p className="text-sm text-muted-foreground">{student.htin} - {student.cohort}</p>
          <p className="text-sm leading-5">{student.topic || 'Topic not registered'}</p>
          <Badge variant="outline" className="max-w-full whitespace-normal">
            <span className="sr-only">Student status: </span>{schoolStudentStatusLabels[student.status]}
          </Badge>
        </div>
      ),
    },
    {
      key: 'submission', label: 'Latest submission',
      render: ({ student, submission, summary }) => (
        <div className="space-y-2 [overflow-wrap:anywhere]">
          {submission ? (
            <>
              <Badge variant="outline" className={summary.pending
                ? 'whitespace-normal border-warning/25 bg-warning-muted text-warning-foreground'
                : 'whitespace-normal border-border bg-muted text-foreground'}>
                {summary.decision}
              </Badge>
              <p>{submission.fileName}</p>
              <time dateTime={submission.submittedAt} className="block text-xs text-muted-foreground">
                {new Date(submission.submittedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </time>
            </>
          ) : (
            <>
              <p>No submission yet</p>
              <p className="text-sm text-muted-foreground">{student.currentStage}</p>
            </>
          )}
        </div>
      ),
    },
    {
      key: 'review', label: 'Supervisor review',
      render: ({ summary, comments }) => (
        <div className="space-y-1.5">
          <p className="font-medium tabular-nums">{summary.mark}</p>
          {summary.scope && <p className="text-sm text-muted-foreground">{summary.scope}</p>}
          <p className="text-sm">{comments} open {comments === 1 ? 'comment' : 'comments'}</p>
        </div>
      ),
    },
    {
      key: 'actions', label: 'Actions',
      render: ({ student, summary }) => (
        <Button asChild variant={summary.pending ? 'default' : 'outline'} className="h-auto min-h-11 w-full gap-2 whitespace-normal px-3 sm:w-auto">
          <Link to={`/supervisor-students/${student.id}`} aria-label={`Open review for ${student.name}`}>
            <FileSearch size={16} />Open review
          </Link>
        </Button>
      ),
    },
  ]}/>;
}
