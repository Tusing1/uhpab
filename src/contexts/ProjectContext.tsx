import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { toast } from "sonner";

import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { defaultProjectProgress as defaultProgress, projectFromDatabase as convertToProjectType, projectToDatabase as convertToDbFormat } from '@/lib/projectPersistence';
import { Project } from "@/types";
import { runtimeConfig, isSupabaseConfigured } from '@/lib/runtimeConfig';
import type { ReportTransitionPlan } from '@/lib/researchWorkspace/studyJourney';
import { assertDocumentDeletionAllowed } from '@/lib/researchRetention';
import { mutateStoredProjects, ProjectConflictError, readStoredProjects, replaceStoredProject, saveCloudProject, readCurrentProjectId, rememberCurrentProject } from '@/lib/projectSave';
import { initialProjectChapters, type ProjectTopicSelection } from '@/lib/projectSetup';

interface ProjectContextType {
  projects: Project[];
  currentProject: Project | null;
  isLoading: boolean;
  loadError: string | null;
  reloadProjects: () => void;
  createProject: (title: string, type: "proposal" | "report", topic?: ProjectTopicSelection | null) => Promise<Project>;
  createReportFromProposal: (plan: ReportTransitionPlan, confirmedHash: string) => Promise<Project>;
  startReport: (source: Project) => Promise<Project>;
  saveSurveyDraft: (chapters:Project['chapters'],title:string,runId:string,owner:string,source?:Project)=>Promise<Project>;
  saveAnnualPair: (drafts:ReturnType<typeof import('@/lib/annualManuscript').annualManuscripts>, proposalId:string, owner:string)=>Promise<Project[]>;
  getProject: (id: string) => Project | null;
  readSavedProject: (id: string) => Promise<Project | null>;
  updateProject: (project: Project) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  setCurrentProject: (project: Project | null) => void;
  importAnalyzedDocument: (file: File, documentType: "proposal" | "report", issues: string[]) => Promise<Project>;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Exercise authenticated services against device-only manuscripts in local QA.
const localManuscripts = import.meta.env.DEV && import.meta.env.VITE_DEVICE_ONLY_PROJECTS === 'true';
const canUseRemoteProjects = (userId?: string) => !localManuscripts && Boolean(supabase && userId && uuidPattern.test(userId));
const getRemoteSchoolId = (schoolId?: string | null) => (schoolId && uuidPattern.test(schoolId) ? schoolId : null);
async function manuscriptRequest<T>(send:(signal:AbortSignal)=>PromiseLike<T>){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),60000);
  try{return await send(controller.signal)}
  finally{clearTimeout(timer)}
}
const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return "Unknown error";
};

export const ProjectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isLoading: authLoading } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadedOwner, setLoadedOwner] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const reloadProjects = () => setReloadVersion(value => value + 1);
  const activeOwner=useRef(user?.id); activeOwner.current=user?.id;

  useEffect(() => {
    let cancelled=false;
    if (!user?.id) {
      setProjects([]);
      setCurrentProject(null);
      setLoadError(null);
      setLoadedOwner(null);
      setIsLoading(false);
      return;
    }

    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),45000);
    const loadProjects = async () => {
      setIsLoading(true);
      setLoadError(null);
      setProjects([]);
      setCurrentProject(null);

      try {
        if (canUseRemoteProjects(user.id)) {
          const { data, error } = await supabase!
            .from("projects")
            .select("*")
            .eq("user_id", user.id)
            .order("updated_at", { ascending: false })
            .abortSignal(controller.signal);

          if (error) throw error;

          const remoteProjects = (data || []).map(convertToProjectType);
          if (cancelled || activeOwner.current!==user.id) return;
          setProjects(remoteProjects);

          const savedProjectId = readCurrentProjectId(() => window.localStorage);
          setCurrentProject(savedProjectId ? remoteProjects.find((project) => project.id === savedProjectId) || null : null);
          return;
        }

        const localProjects = readStoredProjects(window.localStorage,user.id);
        if (cancelled || activeOwner.current!==user.id) return;
        setProjects(localProjects);

        const savedProjectId = readCurrentProjectId(() => window.localStorage);
        setCurrentProject(savedProjectId ? localProjects.find((project) => project.id === savedProjectId) || null : null);
      } catch (error) {
        if (cancelled || activeOwner.current!==user.id) return;
        if(import.meta.env.DEV)console.error("Could not load projects", error);
        setProjects([]);
        setCurrentProject(null);
        setLoadError('Your saved projects could not be loaded. Check your connection or browser storage, then try again. Nothing has been replaced.');
        toast.error("Projects could not be loaded");
      } finally {
        clearTimeout(timeout);
        if (!cancelled && activeOwner.current===user.id) {
          setLoadedOwner(user.id);
          setIsLoading(false);
        }
      }
    };

    void loadProjects();
    return ()=>{cancelled=true;clearTimeout(timeout);controller.abort()};
  }, [user?.id, reloadVersion]);

  const createProject = async (title: string, type: "proposal" | "report", topic?: ProjectTopicSelection | null): Promise<Project> => {
    if (!user?.id) throw new Error("User must be logged in to create a project");

    setIsLoading(true);
    const now = new Date().toISOString();
    const chapters = initialProjectChapters(title, topic);

    try {
      if (canUseRemoteProjects(user.id)) {
        const { data, error } = await supabase!
          .from("projects")
          .insert({
            title,
            type,
            user_id: user.id,
            school_id: getRemoteSchoolId(user.schoolId),
            progress: defaultProgress(type),
            chapters,
            created_at: now,
            updated_at: now,
          })
          .select("*")
          .single();

        if (error || !data) throw error || new Error("Project did not save.");
        if(activeOwner.current!==user.id) throw new Error('Account changed while saving. Reopen the project in its owner account.');

        const createdProject = convertToProjectType(data);
        setProjects((current) => [createdProject, ...current]);
        setCurrentProject(createdProject);
        rememberCurrentProject(() => window.localStorage, createdProject.id);
        toast.success("Project created");
        return createdProject;
      }

      const newProject: Project = {
        id: uuidv4(),
        userId: user.id,
        title,
        type,
        createdAt: now,
        updatedAt: now,
        progress: defaultProgress(type),
        chapters,
        schoolId: user.schoolId,
      };

      const nextProjects = await mutateStoredProjects(user.id,current=>[newProject,...current]);
      if(activeOwner.current!==user.id) throw new Error('Account changed while saving. Reopen this project in its owner account.');
      setProjects(nextProjects);
      setCurrentProject(newProject);
      rememberCurrentProject(() => window.localStorage, newProject.id);
      toast.success("Project created");
      return newProject;
    } catch (error) {
      const message = getErrorMessage(error);
      toast.error(`Failed to create project: ${message}`);
      throw new Error(message);
    } finally {
      if(activeOwner.current===user.id) setIsLoading(false);
    }
  };

  const getProject = (id: string): Project | null => projects.find((project) => project.id === id && project.userId===user?.id) || null;

  const readSavedProject = async (id: string): Promise<Project | null> => {
    const ownerId = user?.id;
    if (!ownerId || activeOwner.current !== ownerId) throw new Error('Sign in to the project owner account.');
    let project: Project | null;
    if (canUseRemoteProjects(ownerId)) {
      const { data, error } = await manuscriptRequest(signal=>supabase!.from('projects').select('*').eq('id', id).eq('user_id', ownerId).abortSignal(signal).maybeSingle());
      if (error) throw new Error('The saved section could not be checked. Check your connection; nothing was changed.');
      project = data ? convertToProjectType(data) : null;
    } else project = readStoredProjects(window.localStorage, ownerId).find(item => item.id === id) || null;
    if (activeOwner.current !== ownerId) throw new Error('The account changed. Nothing was changed.');
    return project?.userId === ownerId ? project : null;
  };

  const createReportFromProposal = async (plan: ReportTransitionPlan, confirmedHash: string): Promise<Project> => {
    if (!import.meta.env.DEV || !runtimeConfig.projectStudyJourney || isSupabaseConfigured || !user?.id || plan.ownerId !== user.id) throw new Error('The local study connection is not enabled for this account.');
    const { confirmReportTransition } = await import('@/lib/researchWorkspace/studyJourney');
    const { createProjectRevisionArchive } = await import('@/lib/researchWorkspace/revisionArchive');
    let committed: Project[] | null = null;
    const saved = await confirmReportTransition(plan, confirmedHash, { ownerId: user.id, projectId: plan.proposalId, archive: createProjectRevisionArchive(),
      readSaved: async scope => readStoredProjects(window.localStorage, user.id).find(project => project.id === scope.projectId) || null },
    async change => { const next = await mutateStoredProjects(user.id, current => { if (activeOwner.current !== user.id) throw new Error('The project owner account changed. No report was created.'); return change(current); }); committed = next; return next; });
    if (activeOwner.current !== user.id) throw new Error('Account changed while saving. Reopen the proposal in its owner account to check its linked report.');
    if (committed) setProjects(committed);
    setCurrentProject(saved);
    return saved;
  };

  const saveAnnualPair:ProjectContextType['saveAnnualPair']=async(drafts,proposalId,owner)=>{
    if(!user || owner!==user.id || activeOwner.current!==owner || !canUseRemoteProjects(owner))throw Error('Sign in to your cloud account to save both drafts.');
    const {draftFromSavedProposal,originId}=await import('@/lib/reportDraft');
    const now=new Date().toISOString();
    const proposal:Project={id:proposalId,title:drafts.title,type:'proposal',userId:owner,schoolId:getRemoteSchoolId(user.schoolId)||undefined,
      createdAt:now,updatedAt:now,progress:defaultProgress('proposal'),chapters:drafts.proposal};
    const linked=draftFromSavedProposal(proposal,proposal,owner);
    const report={...linked,chapters:{...linked.chapters,...drafts.report}};
    if(activeOwner.current!==owner)throw Error('Account changed.');
    // A single insert commits both manuscripts or neither. Reconcile a lost response by ID, never upsert.
    const {data,error}=await manuscriptRequest(signal=>supabase!.from('projects').insert([proposal,report].map(convertToDbFormat)).select('*').abortSignal(signal));
    if(error && error.code!=='23505')throw Error('Save not confirmed. Retry saving in this tab to check both drafts without rewriting.');
    const saved=data?.map(convertToProjectType)??[await readSavedProject(proposal.id),await readSavedProject(report.id)];
    const a=saved.find(v=>v?.id===proposal.id),b=saved.find(v=>v?.id===report.id);
    if(activeOwner.current!==owner||a?.type!=='proposal'||b?.type!=='report'||a.userId!==owner||b.userId!==owner||originId(b)!==a.id)
      throw Error('Could not confirm both projects. Check your project library.');
    setProjects(current=>[b,a,...current.filter(v=>v.id!==a.id&&v.id!==b.id)]);
    return [a,b];
  };

  const saveSurveyDraft:ProjectContextType['saveSurveyDraft']=async(chapters,title,runId,owner,source)=>{
    const check=()=>{
      if(!user||owner!==user.id||activeOwner.current!==owner||!canUseRemoteProjects(owner))
        throw Error('Reopen the survey in the original cloud account.');
    };
    check();
    const {draftFromSavedProposal,originId}=await import('@/lib/reportDraft');
    const now=new Date().toISOString();
    const base:Project=source?draftFromSavedProposal(source,await readSavedProject(source.id),owner):{
      id:runId,userId:owner,type:'proposal',title,createdAt:now,updatedAt:now,progress:defaultProgress('proposal'),
      schoolId:getRemoteSchoolId(user?.schoolId)||undefined,chapters:{}
    };
    const draft={...base,chapters:{...base.chapters,...chapters,_surveyRun:runId}};
    check();
    const {data,error}=await manuscriptRequest(signal=>supabase!.from('projects').insert(convertToDbFormat(draft)).select('*').abortSignal(signal).single());
    if(error&&error.code!=='23505')throw Error('Unable to verify the save. Retry here without regenerating.');
    const saved=data?convertToProjectType(data):await readSavedProject(base.id);
    check();
    if(!saved||saved.userId!==owner||saved.chapters._surveyRun!==runId||saved.type!==base.type||
      (source&&originId(saved)!==source.id))throw Error('Another draft exists or the save could not be confirmed. Check your projects; no existing work was replaced.');
    setProjects(current=>[saved,...current.filter(p=>p.id!==saved.id)]);
    return saved;
  };

  const startReport = async (source: Project) => {
    if (!user || source.userId !== user.id) throw Error('Open the proposal in its owner account.');
    const { draftFromSavedProposal, originId } = await import('@/lib/reportDraft');
    const draft = draftFromSavedProposal(source, await readSavedProject(source.id), user.id);
    let saved: Project;
    if (canUseRemoteProjects(user.id)) {
      const {data,error} = await supabase!.from('projects').insert(convertToDbFormat(draft)).select('*').single();
      if (error && error.code !== '23505') throw Error('Report save could not be confirmed. Reload your projects before retrying.');
      const result = data ? convertToProjectType(data) : await readSavedProject(draft.id);
      if (!result || result.userId !== user.id || originId(result) !== source.id) throw Error('Could not verify the linked report. Reload your projects.');
      saved = result;
    } else {
      const next = await mutateStoredProjects(user.id, current => {
        if (activeOwner.current !== user.id || !current.some(p=>p.id===source.id && p.updatedAt===source.updatedAt)) throw Error('Reload the saved proposal.');
        return current.some(p=>p.id===draft.id) ? current : [draft,...current];
      });
      const result = next.find(p=>p.id===draft.id);
      if (!result || originId(result)!==source.id) throw Error('Could not verify the linked report.');
      saved = result;
    }
    if (activeOwner.current !== user.id) throw Error('Account changed. Reopen your projects.');
    setProjects(current=>[saved,...current.filter(p=>p.id!==saved.id)]);
    setCurrentProject(saved);
    rememberCurrentProject(() => window.localStorage, saved.id);
    return saved;
  };

  const updateProject = async (project: Project): Promise<Project> => {
    try {
      if (!user?.id || user.id!==project.userId) throw new Error('Sign in to the project owner account before saving.');
      if (canUseRemoteProjects(project.userId)) {
        const remoteProject = await saveCloudProject(supabase!,project,user.id);
        if(activeOwner.current!==user.id) throw new Error('Account changed while saving. Reopen this project in its owner account to check the saved version.');
        setProjects((current) => current.map((item) => (item.id === project.id ? remoteProject : item)));
        if (currentProject?.id === project.id) setCurrentProject(remoteProject);
        return remoteProject;
      }

      const nextProjects = await mutateStoredProjects(user.id,current=>replaceStoredProject(current,project,user.id));
      if(activeOwner.current!==user.id) throw new Error('Account changed while saving. Reopen this project in its owner account to check the saved version.');
      const updatedProject=nextProjects.find(item=>item.id===project.id)!;
      setProjects(nextProjects);
      if (currentProject?.id === project.id) setCurrentProject(updatedProject);
      return updatedProject;
    } catch (error) {
      const message = getErrorMessage(error);
      toast.error(`Failed to update project: ${message}`);
      throw new Error(message);
    }
  };

  const deleteProject = async (id: string): Promise<void> => {
    assertDocumentDeletionAllowed();
    if (!user?.id) return;

    setIsLoading(true);

    try {
      if (canUseRemoteProjects(user.id)) {
        const previous=projects.find(project=>project.id===id && project.userId===user.id);
        if(!previous) throw new ProjectConflictError();
        const {data,error} = await supabase!.from("projects").delete().eq("id",id).eq('user_id',user.id).eq('updated_at',previous.updatedAt).select('id').maybeSingle();
        if(error) throw error;
        if(!data) throw new ProjectConflictError();
      }
      const nextProjects = canUseRemoteProjects(user.id)?projects.filter(project=>project.id!==id):await mutateStoredProjects(user.id,current=>{
        const expected=projects.find(project=>project.id===id);
        const latest=current.find(project=>project.id===id);
        if(!expected || !latest || expected.updatedAt!==latest.updatedAt) throw new ProjectConflictError();
        return current.filter(project=>project.id!==id);
      });
      if(activeOwner.current!==user.id) return;
      setProjects(current => canUseRemoteProjects(user.id) ? current.filter(project => project.id !== id) : nextProjects);

      if (currentProject?.id === id) {
        setCurrentProject(null);
        window.localStorage.removeItem("currentProjectId");
      }
    } catch (error) {
      const message = getErrorMessage(error);
      toast.error(`Failed to delete project: ${message}`);
      throw new Error(message);
    } finally {
      if(activeOwner.current===user.id) setIsLoading(false);
    }
  };

  const importAnalyzedDocument = async (
    file: File,
    documentType: "proposal" | "report",
    issues: string[],
  ): Promise<Project> => {
    if (!user?.id) throw new Error("User must be logged in to import a document");

    const now = new Date().toISOString();
    const title = `${file.name.replace(/\.[^.]+$/, "")} (Imported)`;
    const importedProject: Project = {
      id: uuidv4(),
      userId: user.id,
      title,
      type: documentType,
      createdAt: now,
      updatedAt: now,
      progress: {
        ...defaultProgress(documentType),
        chapter1: 30,
        chapter2: 20,
        chapter3: 10,
      },
      chapters: {
        chapter1: {
          issuesNeedingAttention: issues.slice(0, 2).join("\n\n"),
          background: "Imported document background section requires refinement.",
        },
      },
      importedFrom: {
        fileName: file.name,
        importDate: now,
        analysisIssues: issues,
      },
      schoolId: user.schoolId,
    };

    setIsLoading(true);

    try {
      if (canUseRemoteProjects(user.id)) {
        const { data, error } = await supabase!
          .from("projects")
          .insert({
            ...convertToDbFormat(importedProject),
            school_id: getRemoteSchoolId(user.schoolId),
          })
          .select("*")
          .single();

        if (error || !data) throw error || new Error("Failed to import document");
        if(activeOwner.current!==user.id) throw new Error('Account changed while saving. Reopen the project in its owner account.');

        const createdProject = convertToProjectType(data);
        setProjects((current) => [createdProject, ...current]);
        setCurrentProject(createdProject);
        rememberCurrentProject(() => window.localStorage, createdProject.id);
        toast.success("Document imported as project");
        return createdProject;
      }

      const nextProjects = await mutateStoredProjects(user.id,current=>[importedProject,...current]);
      if(activeOwner.current!==user.id) throw new Error('Account changed while saving. Reopen this project in its owner account.');
      setProjects(nextProjects);
      setCurrentProject(importedProject);
      rememberCurrentProject(() => window.localStorage, importedProject.id);
      toast.success("Document imported as project");
      return importedProject;
    } catch (error) {
      const message = getErrorMessage(error);
      toast.error(`Failed to import document: ${message}`);
      throw new Error(message);
    } finally {
      if(activeOwner.current===user.id) setIsLoading(false);
    }
  };

  return (
    <ProjectContext.Provider
      value={{
        projects: projects.filter(project=>project.userId===user?.id),
        currentProject: currentProject?.userId===user?.id?currentProject:null,
        isLoading: authLoading || isLoading || Boolean(user?.id && loadedOwner !== user.id),
        loadError: loadedOwner === user?.id ? loadError : null,
        reloadProjects,
        createProject,
        startReport,
        saveAnnualPair,
        saveSurveyDraft,
        createReportFromProposal,
        getProject,
        readSavedProject,
        updateProject,
        deleteProject,
        setCurrentProject,
        importAnalyzedDocument,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
};

export const useProjects = () => {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error("useProjects must be used within a ProjectProvider");
  }
  return context;
};
