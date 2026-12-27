import { Link } from 'react-router-dom';
import { BookOpen, FileText } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage } from '@/components/workspace/WorkspacePage';
import { Button } from '@/components/ui/button';

export default function SchoolConnectionUnavailable() {
  return <DashboardLayout><WorkspacePage className="max-w-3xl space-y-6">
    <h1 className="text-2xl font-semibold">School supervision</h1>
    <ol className="list-decimal space-y-3 pl-5 leading-7">
      <li>Check your school and role. Administrators can invite supervisors and register students by HTIN.</li>
      <li>Students request supervision from a school project. The administrator assigns a supervisor and sets a deadline.</li>
      <li>Supervisors review submitted copies, add comments and check revisions. Unsubmitted changes stay private.</li>
    </ol>
    <div className="flex flex-wrap gap-3">
      <Button asChild><Link to="/school-access"><BookOpen/>School access</Link></Button>
      <Button asChild variant="outline"><Link to="/manuscript-review"><FileText/>Supervisor review</Link></Button>
    </div>
  </WorkspacePage></DashboardLayout>;
}
