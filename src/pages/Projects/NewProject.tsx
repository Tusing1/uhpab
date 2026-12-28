
import React, { useState, useEffect, useRef } from 'react';
import './project-library.css';
import { useNavigate, useLocation } from 'react-router-dom';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage, WorkspacePageHeader } from '@/components/workspace/WorkspacePage';
import {

  WorkspaceStatusNote,
  WorkspaceTextField,
} from '@/components/workspace/WorkspaceWorkflow';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useProjects } from '@/contexts/ProjectContext';
import { useAuth } from '@/contexts/AuthContext';
import { 
  RadioGroup,
  RadioGroupItem
} from '@/components/ui/radio-group';
import { topicGuidelines } from '@/data/uhpabGuidelines';
import {
  FileText,
  BookOpen,
  FileCheck,
  ArrowLeft,
  ArrowRight,
  Check,
  Lightbulb,

  Sparkles,
  AlertCircle,
  Loader
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { toast } from "sonner";
import { TopicAssessment, TopicAssessmentResult } from '@/components/projects/TopicAssessment';
import { TopicAssessmentResults } from '@/components/projects/TopicAssessmentResult';
import { cn } from '@/lib/utils';
import { getPreferredProjectType } from '@/lib/userPreferences';
import { matchingTopicSelection, type ProjectTopicSelection } from '@/lib/projectSetup';

type TopicHandoff = ProjectTopicSelection;
const AnnualDrafts = React.lazy(()=>import('@/components/projects/AnnualDrafts'));
const SurveyDrafts = React.lazy(()=>import('@/components/projects/SurveyDrafts'));

const isProjectType = (value: unknown): value is 'proposal' | 'report' =>
  value === 'proposal' || value === 'report';

const getRequestedProjectType = (location: ReturnType<typeof useLocation>): 'proposal' | 'report' | null => {
  const state = location.state as { defaultType?: unknown; projectType?: unknown } | null;
  const fromState = state?.defaultType || state?.projectType;
  const fromQuery = new URLSearchParams(location.search).get('type');

  if (isProjectType(fromState)) return fromState;
  if (isProjectType(fromQuery)) return fromQuery;
  return null;
};

const NewProject = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const requestedProjectType = getRequestedProjectType(location);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'proposal' | 'report'>(() => requestedProjectType || getPreferredProjectType());
  const [step, setStep] = useState(1);
  const [annual,setAnnual]=useState(false);
  const surveyId=new URLSearchParams(location.search).get('survey');
  const [survey,setSurvey]=useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const createLock = useRef(false);
  const [error, setError] = useState('');
  const [longTitleAccepted, setLongTitleAccepted] = useState(false);
  const [topicAssessmentResults, setTopicAssessmentResults] = useState<TopicAssessmentResult | null>(null);
  const [topicHandoff, setTopicHandoff] = useState<TopicHandoff | null>(null);
  const { createProject } = useProjects();
  const { user } = useAuth();
  const stepRef = useRef<HTMLParagraphElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step;
      stepRef.current?.focus({preventScroll:true});
      stepRef.current?.scrollIntoView({block:'nearest'});
    }
  }, [step]);
  const missingIdentity = [
    !user?.name?.trim() && 'candidate name',
    !(user?.htin || user?.studentId)?.trim() && 'HTIN',
    !user?.className?.trim() && 'course or programme',
  ].filter(Boolean);

  useEffect(() => {
    const nextRequestedType = getRequestedProjectType(location);
    if (nextRequestedType) {
      setType(nextRequestedType);
    }

    const passedTitle = location.state?.prefillTitle;
    const fromRegistration = nextRequestedType === 'proposal' &&
      new URLSearchParams(location.search).get('from') === 'signup';
    const prefill = typeof passedTitle === 'string' && passedTitle.trim()
      ? passedTitle : fromRegistration ? user?.researchTopic?.trim() : undefined;
    if (prefill) {
      setTitle(prefill);
      setLongTitleAccepted(false);
      setTopicHandoff(location.state?.topicHandoff || null);
      setStep(2);
    }
  }, [location, user?.researchTopic]);

  const documentLabel = type === 'report' ? 'final report' : 'proposal';
  const documentTitle = type === 'report' ? 'Create final report' : 'Create research proposal';
  const documentDescription = type === 'report'
    ? 'You’ll start on the title page. You can add your findings later.'
    : 'You’ll start on the title page. You can edit the proposal as you go.';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createLock.current) return;
    
    if (!title.trim()) {
      setError("Please enter a project title");
      toast.error("Please enter a project title");
      return;
    }
    if (getTitleWordCount() > 20 && !longTitleAccepted) {
      setError('Shorten your title or confirm that you want to keep it.');
      return;
    }
    
    createLock.current = true;
    setIsCreating(true);
    setError('');
    
    try {
      const newProject = await createProject(title.trim(), type, matchingTopicSelection(title, topicHandoff));
      
      if (newProject && newProject.id) {
        navigate(`/projects/${newProject.id}/edit`);
      } else {
        throw new Error("Invalid project data returned");
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to create project. Please try again.";
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      createLock.current = false;
      setIsCreating(false);
    }
  };

  const handleGoToTopicGenerator = () => {
    navigate(`/research-topic-generator?type=${type}`, {
      state: { projectType: type },
    });
  };

  const handleTypeChange = (value: string) => {
    setType(value as 'proposal' | 'report');
  };

  const getTitleWordCount = () => title.trim().split(/\s+/).filter(Boolean).length;



  const handleTitleChange = (value: string) => {
    setTitle(value);
    setLongTitleAccepted(false);
    setError('');
  };

  const handleContinueFromTitle = () => {
    if (title.trim()) setStep(2);
  };

  const handleAssessTopic = () => {
    setStep(3);
  };

  const handleAssessmentComplete = (result: TopicAssessmentResult) => {
    setTopicAssessmentResults(result);
    handleTitleChange(result.topic);
    setStep(4);
  };

  const handleCancelAssessment = () => {
    setStep(2);
  };

  const handleEditTopic = () => {
    setStep(3);
  };

  const handleProceedFromAssessment = () => {
    setStep(2);
  };

  const stepLabels = ["Project type and title", "Confirm details", "Assess topic", "Review assessment"];
  const currentStepLabel = stepLabels[step - 1] || "Project setup";

  const titleWordCount = getTitleWordCount();
  const matchingTopic = matchingTopicSelection(title, topicHandoff);

  return (
    <DashboardLayout>
      <WorkspacePage className="project-setup space-y-4" dockPadding="none">
        {survey||surveyId ? <React.Suspense fallback={<p role="status">Opening survey...</p>}>
          <SurveyDrafts key={(user?.id||'')+surveyId} title={title} sourceId={surveyId} back={()=>surveyId?navigate('/projects'):setSurvey(false)}/>
        </React.Suspense> : annual ? <React.Suspense fallback={<p role="status">Opening published data...</p>}>
          <AnnualDrafts key={user?.id} back={()=>setAnnual(false)} title={title}/>
        </React.Suspense> : <>
        <WorkspacePageHeader
          eyebrow="Project setup"
          title={documentTitle}
          description={documentDescription}
          tone="info"
          icon={<FileText className="h-4 w-4" />}
          actions={
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              disabled={isCreating}
              onClick={() => navigate('/projects')}
            >
              <ArrowLeft className="h-4 w-4" />
              Back to projects
            </Button>
          }
        >
          <p ref={stepRef} tabIndex={-1} role="status" className="setup-step scroll-mt-24">{step <= 2 ? `Step ${step} of 2` : 'Optional topic assessment'} · {currentStepLabel}</p>
          {step <= 2 && <div aria-hidden="true" className="setup-meter"><span/><span data-reached={step === 2}/></div>}
        </WorkspacePageHeader>

        <section className={cn("min-w-0", step <= 2 && "project-setup-form")}>
            {step === 1 && (
              <div className="space-y-5">
                <h2 id="setup-type" className="font-semibold">What are you writing?</h2>
                <RadioGroup 
                  value={type} 
                  onValueChange={handleTypeChange}
                  aria-label="Document type" className="setup-types grid gap-3 sm:grid-cols-2"
                >
                  <div>
                    <RadioGroupItem
                      value="proposal"
                      id="proposal"
                      className="peer sr-only"
                    />
                    <Label
                      htmlFor="proposal"
                      className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border bg-card p-3 hover:border-primary/50 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5"
                    >
                      <FileText className="h-5 w-5 shrink-0 text-primary" />
                      <div className="space-y-1">
                        <div className="font-medium">Research Proposal</div>
                        <div className="text-sm text-muted-foreground">
                          Plan a study · Chapters 1–3
                        </div>
                      </div>
                      <Check className="setup-check ml-auto shrink-0" size={18} aria-hidden="true" />
                    </Label>
                  </div>
                  
                  <div>
                    <RadioGroupItem
                      value="report"
                      id="report"
                      className="peer sr-only"
                    />
                    <Label
                      htmlFor="report"
                      className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border bg-card p-3 hover:border-primary/50 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5"
                    >
                      <BookOpen className="h-5 w-5 shrink-0 text-primary" />
                      <div className="space-y-1">
                        <div className="font-medium">Final Report</div>
                        <div className="text-sm text-muted-foreground">
                          Present findings · Chapters 1–5
                        </div>
                      </div>
                      <Check className="setup-check ml-auto shrink-0" size={18} aria-hidden="true" />
                    </Label>
                  </div>
                </RadioGroup>
                <div className="grid gap-3 md:grid-cols-2">
                <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal" onClick={()=>setSurvey(true)}>
                  <FileCheck size={18}/> Start a questionnaire study
                </Button>
                <Button type="button" variant="outline" className="min-h-11 h-auto whitespace-normal" onClick={()=>setAnnual(true)}>
                  <BookOpen size={18}/> Draft both from published annual data
                </Button>
                </div>

                <div className="space-y-2">
                  <WorkspaceTextField
                    id="title"
                    label="Project title"
                    rows={3}
                    aria-describedby="title-word-count title-guidance"
                    value={title}
                    onChange={(event) => handleTitleChange(event.target.value)}
                    placeholder="Type or paste your research title"
                    className="min-h-28"
                  />
                  <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
                    <p id="title-guidance">Include the issue, who you will study and where.</p>
                    <span id="title-word-count" className={titleWordCount > 20 ? 'font-medium text-destructive' : ''}>{titleWordCount}/20 words</span>
                  </div>
                  {!title.trim() && <Button type="button" variant="link" className="min-h-11 gap-2 px-0" onClick={handleGoToTopicGenerator}>
                    <Sparkles className="h-4 w-4" />Help me find a topic
                  </Button>}
                </div>
                
                <Button 
                  onClick={handleContinueFromTitle} 
                  className="w-full min-h-11"
                  disabled={!title.trim()}
                >
                  Continue <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </div>
            )}
            
            {step === 2 && (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-4">
                  <div className="min-w-0 space-y-4 border-b pb-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold">Confirm your {documentLabel}</h2>
                      <span id="confirm-title-word-count" className={cn(
                        "text-sm tabular-nums", titleWordCount > 20 ? 'text-destructive' : 'text-muted-foreground'
                      )}>
                        {titleWordCount}/20 words
                      </span>
                    </div>
                    <div className="grid gap-2">
                      <WorkspaceTextField
                        id="confirm-title"
                        label="Project title"
                        rows={3}
                        disabled={isCreating}
                        aria-describedby="confirm-title-word-count confirm-title-guidance"
                        value={title}
                        onChange={(event) => handleTitleChange(event.target.value)}
                        className="min-h-28"
                        placeholder="Enter the exact research title"
                      />
                      <p id="confirm-title-guidance" className="text-sm text-muted-foreground">
                        You can still correct spelling or wording before creating the {documentLabel}.
                      </p>
                    </div>
                  </div>

                  {topicHandoff && matchingTopicSelection(title, topicHandoff) && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-950">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">
                          Topic builder details carried forward
                          {topicHandoff.optionNumber ? ` from option ${topicHandoff.optionNumber}` : ""}
                        </p>
                        {typeof topicHandoff.readinessScore === "number" && (
                          <span className="rounded-md border border-emerald-200 bg-card px-2 py-1 text-xs font-semibold">
                            {topicHandoff.readinessScore}/10 readiness
                          </span>
                        )}
                      </div>
                      <div className="mt-3 grid gap-2 md:grid-cols-2">
                        <p><span className="font-medium">Independent variable:</span> {topicHandoff.iv || "Not detected"}</p>
                        <p><span className="font-medium">Dependent variable:</span> {topicHandoff.dv || "Not detected"}</p>
                        <p><span className="font-medium">Respondents:</span> {topicHandoff.population || "Not detected"}</p>
                        <p><span className="font-medium">Study area:</span> {topicHandoff.studyArea || "Not detected"}</p>
                      </div>
                    </div>
                  )}
                  {topicHandoff && !matchingTopicSelection(title, topicHandoff) && (
                    <WorkspaceStatusNote title="Title changed" tone="warning" description="The earlier topic details will not be applied to this revised title. Check the study details in your writing workspace." />
                  )}

                  {missingIdentity.length > 0 && (
                    <WorkspaceStatusNote
                      title="Title-page details missing"
                      description={`Missing: ${missingIdentity.join(', ')}. On the Title Page, choose Edit section and replace the bracketed details before submitting.`}
                      tone="warning"
                    />
                  )}
                  
                {titleWordCount > 20 && (
                  <label className="flex min-h-11 items-start gap-3 border-l-2 border-amber-500 pl-3 text-sm">
                    <input className="mt-1 h-4 w-4 shrink-0" type="checkbox" required disabled={isCreating}
                      checked={longTitleAccepted} onChange={event => setLongTitleAccepted(event.target.checked)} />
                    <span>This title has {titleWordCount} words. UHPAB recommends up to 20. Keep this longer title anyway.</span>
                  </label>
                )}
                </div>
                
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>
                      {error}
                    </AlertDescription>
                  </Alert>
                )}
                
                <div className="confirm-actions flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <Button 
                    type="button" 
                    variant="outline" 
                    onClick={() => { setError(''); setStep(1); }}
                    className="flex-1"
                    disabled={isCreating}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAssessTopic}
                    className="flex-1 gap-2"
                    disabled={isCreating}
                  >
                    <Lightbulb size={16} />
                    Assess topic (optional)
                  </Button>
                  <Button 
                    type="submit" 
                    disabled={!title.trim() || isCreating || (titleWordCount > 20 && !longTitleAccepted)}
                    className="min-h-11 flex-1 gap-2"
                  >
                    {isCreating ? (
                      <>
                        <Loader size={16} className="animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        Create {type === 'report' ? 'Report' : 'Proposal'}
                        <FileCheck size={16} />
                      </>
                    )}
                  </Button>
                </div>
              </form>
            )}
            
            {step === 3 && (
              <TopicAssessment
                initialTopic={title}
                initialVariables={{
                  iv: matchingTopic?.iv,
                  dv: matchingTopic?.dv,
                  population: matchingTopic?.population,
                  location: matchingTopic?.studyArea,
                }}
                onSaveAssessment={handleAssessmentComplete}
                onCancel={handleCancelAssessment}
              />
            )}
            
            {step === 4 && topicAssessmentResults && (
              <TopicAssessmentResults
                result={topicAssessmentResults}
                onProceed={handleProceedFromAssessment}
                onEditTopic={handleEditTopic}
              />
            )}
        </section>
        
        {step === 1 && <details className="project-examples">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-primary">Explore UHPAB topic examples</summary>
          <div className="grid gap-3 md:grid-cols-2 text-sm">
            {topicGuidelines.thematicAreas.slice(0, 6).map((area) => (
              <div key={area.title} className="rounded-lg border bg-muted/25 p-3">
                <h4 className="font-medium text-primary">{area.title}</h4>
                <ul className="mt-1 pl-4 list-disc text-muted-foreground">
                  {area.examples.slice(0, 2).map((example, i) => (
                    <li key={i}>{example}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>}
        </>}
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default NewProject;
