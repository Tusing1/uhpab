
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { authDestination, authLink, describeDestination } from '@/lib/loginReturnPath';
import { PasswordField } from './PasswordField';
import { AuthShell } from '@/components/auth/AuthShell';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from '@/contexts/AuthContext';
import { AlertCircle, CheckCircle2, Loader2, Sparkles, UserPlus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import SchoolPicker from '@/components/forms/SchoolPicker';
import { findSchoolById } from '@/data/schools';
import { courseOptions, otherCourseOption } from '@/data/courses';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const isCustomSchool = (schoolValue: string) => schoolValue.startsWith('custom-school:') && schoolValue.replace('custom-school:', '').trim().length > 0;
const registrationDraftKey = 'uhpab:registration-draft';
type TopicMode = 'have-topic' | 'generate-topic';

function readRegistrationDraft(): Record<string, string> {
  try {
    const saved = window.sessionStorage.getItem(registrationDraftKey);
    const parsed = saved && JSON.parse(saved);
    if (parsed && typeof parsed === 'object') {
      return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
    }
  } catch {
    // Invalid or unavailable storage should not block registration.
  }
  return {};
}

const Register = () => {
  const location = useLocation();
  const destination = authDestination(location.state?.from, location.search);
  const schoolJoin = destination === '/school-access';
  const [initial] = useState<Record<string,string>>(() => schoolJoin ? {} : readRegistrationDraft());
  const [name, setName] = useState(initial.name ?? '');
  const [email, setEmail] = useState(initial.email ?? '');
  const [schoolId, setSchoolId] = useState(initial.schoolId ?? '');
  const [className, setClassName] = useState(initial.className ?? '');
  const [selectedCourse, setSelectedCourse] = useState(initial.selectedCourse ?? '');
  const [htin, setHtin] = useState(initial.htin ?? '');
  const [researchTopic, setResearchTopic] = useState(initial.researchTopic ?? '');
  const [topicMode, setTopicMode] = useState<TopicMode>(initial.topicMode === 'generate-topic' ? 'generate-topic' : 'have-topic');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const { register, isLoading } = useAuth();
  const navigate = useNavigate();
  const requestedPage = destination ?? (topicMode === 'generate-topic'
    ? '/research-topic-generator?from=signup&type=proposal'
    : researchTopic.trim() ? '/projects/new?type=proposal' : '/getting-started');
  const returnTo = requestedPage === '/projects/new?type=proposal' && topicMode === 'have-topic' && researchTopic.trim()
    ? '/projects/new?type=proposal&from=signup' : requestedPage;
  const signupLock = React.useRef(false);
  const alertRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error || confirmationEmail) alertRef.current?.focus();
  }, [error, confirmationEmail]);

  const updateFromInput =
    (setter: React.Dispatch<React.SetStateAction<string>>, transform: (value: string) => string = (value) => value) =>
    (event: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setter(transform(event.currentTarget.value));
    };

  useEffect(() => {
    if (schoolJoin) return;
    const draft = {
      name,
      email,
      schoolId,
      className,
      selectedCourse,
      htin,
      researchTopic,
      topicMode,
    };

    try {
      window.sessionStorage.setItem(registrationDraftKey, JSON.stringify(draft));
    } catch {
      // Losing a draft should not block signup.
    }
  }, [className, email, htin, name, researchTopic, schoolId, selectedCourse, topicMode, schoolJoin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signupLock.current) return;
    setError('');
    const submittedForm = new FormData(e.currentTarget as HTMLFormElement);
    const submittedEmail = String(submittedForm.get('email') || email).trim();
    const submittedPassword = String(submittedForm.get('new-password') || password);
    const submittedConfirmPassword = String(submittedForm.get('confirm-password') || confirmPassword);

    if (!name.trim() || (!schoolJoin && !htin.trim())) {
      setError(schoolJoin ? 'Enter your full name.' : 'Enter your full name and HTIN.');
      return;
    }
    if (submittedPassword !== submittedConfirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!schoolJoin && !findSchoolById(schoolId) && !isCustomSchool(schoolId)) {
      setError('Please choose your school from the list or add it as a new school.');
      return;
    }

    if (!schoolJoin && !className.trim()) {
      setError('Please choose your course or type it under Other.');
      return;
    }

    signupLock.current = true;
    try {
      const result = await register(submittedEmail, submittedPassword, name.trim(), {
        returnTo,
        schoolId: schoolJoin ? '' : schoolId,
        className: schoolJoin ? '' : className,
        htin: schoolJoin ? '' : htin.trim(),
        researchTopic: !schoolJoin && topicMode === 'have-topic' ? researchTopic.trim() || undefined : undefined,
      });
      try { if (!schoolJoin) window.sessionStorage.removeItem(registrationDraftKey); } catch { /* Registration already succeeded. */ }
      if (result.needsEmailConfirmation) {
        setConfirmationEmail(submittedEmail);
        setPassword('');
        setConfirmPassword('');
        return;
      }
      navigate(returnTo, {
        replace: true,
        state: topicMode === 'have-topic' && researchTopic.trim() && returnTo.split(/[?#]/)[0] === '/projects/new'
          ? { prefillTitle: researchTopic.trim() } : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account. Check your connection and try again.');
    } finally {
      signupLock.current = false;
    }
  };

  return (
    <AuthShell
      eyebrow={schoolJoin ? 'School access' : 'Student account'}
      title="Create account"
      description={schoolJoin ? 'Use the email on your invitation or your official school email. Creating an account does not grant school access.' : destination ? `Create your free account to continue to ${describeDestination(destination)}. Use the details on your school records.` : 'Enter your student details as they appear on your school records.'}
      icon={<UserPlus className="h-6 w-6" />}
      contentClassName="max-w-2xl"
      footer={
        <div className="text-center text-sm text-muted-foreground">
          <span>Already have an account? </span>
          <Link to={authLink('/login', confirmationEmail ? returnTo : destination)} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <Alert ref={alertRef} tabIndex={-1} variant="destructive" className="bg-destructive/10 border-destructive/50">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {confirmationEmail && <Alert ref={alertRef} tabIndex={-1} role="status">
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription className="break-words">Open the confirmation link sent to {confirmationEmail} to continue. Sign in if prompted. If you already have an account, sign in below.</AlertDescription>
        </Alert>}
        {!confirmationEmail && <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">Full name</Label>
                  <Input 
                    id="name"
                    name="name"
                    type="text" 
                    autoComplete="name"
                    placeholder="Name on school records" 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onInput={updateFromInput(setName)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input 
                    id="email"
                    name="email"
                    type="text"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="name@example.com" 
                    defaultValue={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onInput={updateFromInput(setEmail)}
                    required
                  />
                </div>
                </div>
                {!schoolJoin && <fieldset className="min-w-0 space-y-4 border-t pt-3">
                  <legend className="pr-3 text-sm font-semibold">School details</legend>
                  <SchoolPicker
                  value={schoolId}
                  onChange={setSchoolId}
                  label="School"
                  required
                  inputId="student-school"
                  placeholder="Choose or type your school"
                />
                <div className="space-y-2">
                  <Label htmlFor="className">Class or course</Label>
                  <Select
                    value={selectedCourse}
                    onValueChange={(value) => {
                      setSelectedCourse(value);
                      setClassName(value === otherCourseOption ? '' : value);
                    }}
                    required
                  >
                    <SelectTrigger id="className" className="text-base md:text-sm">
                      <SelectValue placeholder="Choose your course" />
                    </SelectTrigger>
                    <SelectContent>
                      {courseOptions.map((course) => (
                        <SelectItem key={course} value={course}>
                          {course}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {selectedCourse === otherCourseOption && (
                  <div className="space-y-2">
                    <Label htmlFor="otherCourse">Type your course</Label>
                    <Input
                      id="otherCourse"
                      type="text"
                    placeholder="Enter your course name"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    onInput={updateFromInput(setClassName)}
                    required
                  />
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="htin">Health Trainee Identification Number (HTIN)</Label>
                  <Input 
                    id="htin"
                    aria-describedby="htin-help"
                    name="htin"
                    type="text" 
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="e.g., JUL25/U094/DCM/071/2025" 
                    value={htin}
                    onChange={(e) => setHtin(e.target.value.toUpperCase())}
                    onInput={updateFromInput(setHtin, (value) => value.toUpperCase())}
                    required
                  />
                  <p id="htin-help" className="text-sm text-muted-foreground">Enter the HTIN on your school records. We save it as your student ID for proposal and report title pages.</p>
                </div>
                </fieldset>}
                <fieldset className="min-w-0 border-t pt-3">
                  <legend className="pr-3 text-sm font-semibold">Account security</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="password">Password</Label>
                      <PasswordField
                        id="password"
                        name="new-password"
                        autoComplete="new-password"
                        defaultValue={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onInput={updateFromInput(setPassword)}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="confirmPassword">Confirm password</Label>
                      <PasswordField
                        id="confirmPassword"
                        name="confirm-password"
                        autoComplete="new-password"
                        defaultValue={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        onInput={updateFromInput(setConfirmPassword)}
                        required
                      />
                    </div>
                  </div>
                </fieldset>
                {!schoolJoin && <details className="border-t" open={Boolean(researchTopic || topicMode === 'generate-topic')}>
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Research topic (optional)</summary>
                  <div className="space-y-3 pb-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Button
                      type="button"
                      variant={topicMode === 'have-topic' ? 'default' : 'outline'}
                      className="justify-start gap-2"
                      aria-pressed={topicMode === 'have-topic'} onClick={() => setTopicMode('have-topic')}
                    >
                      I already have a topic
                    </Button>
                    <Button
                      type="button"
                      variant={topicMode === 'generate-topic' ? 'default' : 'outline'}
                      className="justify-start gap-2"
                      aria-pressed={topicMode === 'generate-topic'} onClick={() => setTopicMode('generate-topic')}
                    >
                      <Sparkles className="h-4 w-4" />
                      Help me generate one
                    </Button>
                  </div>
                  {topicMode === 'have-topic' ? (
                    <>
                    <Label className="sr-only" htmlFor="researchTopic">Research topic</Label>
                    <Textarea
                    id="researchTopic"
                    name="researchTopic"
                      value={researchTopic}
                      onChange={(e) => setResearchTopic(e.target.value)}
                      onInput={updateFromInput(setResearchTopic)}
                      placeholder="Paste your topic here if you already have one"
                      className="min-h-20"
                    />
                    </>
                  ) : <p className="text-sm text-muted-foreground">{destination ? 'You will return to your chosen task. The topic builder is available from your dashboard.' : 'The topic builder opens after you sign in.'}</p>}
                  </div>
                </details>}
                <p className="text-sm leading-6 text-muted-foreground">
                  Before creating an account, review the <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">Privacy notice</Link> and <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline">Terms of service</Link>. Both open in a new tab.
                </p>
                <Button type="submit" className="min-h-11 w-full" disabled={isLoading}>
                  {isLoading && <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />}
                  {isLoading ? 'Creating account...' : 'Create account'}
                </Button>
              </form>}
      </div>
    </AuthShell>
  );
};

export default Register;
