
import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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

const Register = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [className, setClassName] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [htin, setHtin] = useState('');
  const [researchTopic, setResearchTopic] = useState('');
  const [topicMode, setTopicMode] = useState<TopicMode>('have-topic');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [draftReady, setDraftReady] = useState(false);
  const [error, setError] = useState('');
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const { register, isLoading } = useAuth();
  const navigate = useNavigate();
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
    try {
      const savedDraft = window.sessionStorage.getItem(registrationDraftKey);
      if (!savedDraft) {
        setDraftReady(true);
        return;
      }

      const parsed = JSON.parse(savedDraft) as {
        name?: string;
        email?: string;
        schoolId?: string;
        className?: string;
        selectedCourse?: string;
        htin?: string;
        researchTopic?: string;
        topicMode?: TopicMode;
      };

      setName(parsed.name || '');
      setEmail(parsed.email || '');
      setSchoolId(parsed.schoolId || '');
      setClassName(parsed.className || '');
      setSelectedCourse(parsed.selectedCourse || '');
      setHtin(parsed.htin || '');
      setResearchTopic(parsed.researchTopic || '');
      if (parsed.topicMode === 'generate-topic') setTopicMode('generate-topic');
    } catch {
      try { window.sessionStorage.removeItem(registrationDraftKey); } catch { /* Draft storage is optional. */ }
    } finally {
      setDraftReady(true);
    }
  }, []);

  useEffect(() => {
    if (!draftReady) return;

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
  }, [className, draftReady, email, htin, name, researchTopic, schoolId, selectedCourse, topicMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signupLock.current) return;
    setError('');
    const submittedForm = new FormData(e.currentTarget as HTMLFormElement);
    const submittedEmail = String(submittedForm.get('email') || email).trim();
    const submittedPassword = String(submittedForm.get('new-password') || password);
    const submittedConfirmPassword = String(submittedForm.get('confirm-password') || confirmPassword);

    if (!name.trim() || !htin.trim()) {
      setError('Enter your full name and HTIN.');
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

    if (!findSchoolById(schoolId) && !isCustomSchool(schoolId)) {
      setError('Please choose your school from the list or add it as a new school.');
      return;
    }

    if (!className.trim()) {
      setError('Please choose your course or type it under Other.');
      return;
    }

    signupLock.current = true;
    try {
      const result = await register(submittedEmail, submittedPassword, name.trim(), {
        schoolId,
        className,
        htin: htin.trim(),
        researchTopic: topicMode === 'have-topic' ? researchTopic.trim() || undefined : undefined,
      });
      try { window.sessionStorage.removeItem(registrationDraftKey); } catch { /* Registration already succeeded. */ }
      if (result.needsEmailConfirmation) {
        setConfirmationEmail(submittedEmail);
        setPassword('');
        setConfirmPassword('');
        return;
      }
      if (topicMode === 'generate-topic') navigate('/research-topic-generator?from=signup&type=proposal');
      else if (researchTopic.trim()) navigate('/projects/new?type=proposal', {state:{prefillTitle:researchTopic.trim()}});
      else navigate('/getting-started');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account. Check your connection and try again.');
    } finally {
      signupLock.current = false;
    }
  };

  return (
    <AuthShell
      eyebrow="Student account"
      title="Create account"
      description="Enter your student details as they appear on your school records."
      icon={<UserPlus className="h-6 w-6" />}
      contentClassName="max-w-2xl"
      footer={
        <div className="text-center text-sm text-muted-foreground">
          <span>Already have an account? </span>
          <Link to="/login" className="font-medium text-primary hover:underline">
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
          <AlertDescription>Check the confirmation email for {confirmationEmail}, then return here to sign in. If you already have an account, sign in instead.</AlertDescription>
        </Alert>}
        {draftReady && !confirmationEmail && <form onSubmit={handleSubmit} className="space-y-4">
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
                <fieldset className="min-w-0 space-y-4 border-t pt-3">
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
                </div>
                </fieldset>
                <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input 
                    id="password"
                    name="new-password"
                    type="password" 
                    autoComplete="new-password"
                    defaultValue={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onInput={updateFromInput(setPassword)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm password</Label>
                  <Input 
                    id="confirmPassword"
                    name="confirm-password"
                    type="password" 
                    autoComplete="new-password"
                    defaultValue={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onInput={updateFromInput(setConfirmPassword)}
                    required
                  />
                </div>
                </div>
                <details className="border-t" open={Boolean(researchTopic || topicMode === 'generate-topic')}>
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
                  ) : <p className="text-sm text-muted-foreground">The topic builder opens after signup if you are signed in. You can also find it on your dashboard.</p>}
                  </div>
                </details>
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
