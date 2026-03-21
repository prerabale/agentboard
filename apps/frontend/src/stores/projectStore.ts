import { create } from 'zustand';
import { projectApi, requirementApi } from '../services/api';
import type { Project, Requirement } from '../types';

interface ProjectState {
  projects: Project[];
  requirements: Requirement[];
  currentProjectId: string | null;
  currentReqId: string | null;
  loading: boolean;
  setCurrentProject: (id: string) => void;
  setCurrentReq: (id: string) => void;
  fetchProjects: () => Promise<void>;
  fetchRequirements: (projectId: string) => Promise<void>;
  createProject: (data: Partial<Project>) => Promise<void>;
  updateProject: (id: string, data: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  requirements: [],
  currentProjectId: null,
  currentReqId: null,
  loading: false,
  
  setCurrentProject: (id) => set({ currentProjectId: id }),
  setCurrentReq: (id) => set({ currentReqId: id }),
  
  fetchProjects: async () => {
    set({ loading: true });
    try {
      const projects = await projectApi.list();
      set({ projects, loading: false });
    } catch (error) {
      console.error('Failed to fetch projects:', error);
      set({ loading: false });
    }
  },
  
  fetchRequirements: async (projectId) => {
    set({ loading: true });
    try {
      const requirements = await requirementApi.list(projectId);
      set({ requirements, loading: false });
    } catch (error) {
      console.error('Failed to fetch requirements:', error);
      set({ loading: false });
    }
  },
  
  createProject: async (data) => {
    try {
      const newProject = await projectApi.create(data);
      set({ projects: [...get().projects, newProject] });
    } catch (error) {
      console.error('Failed to create project:', error);
      throw error;
    }
  },
  
  updateProject: async (id, data) => {
    try {
      const updatedProject = await projectApi.update(id, data);
      set({
        projects: get().projects.map((p) =>
          p.id === id ? updatedProject : p
        ),
      });
    } catch (error) {
      console.error('Failed to update project:', error);
      throw error;
    }
  },
  
  deleteProject: async (id) => {
    try {
      await projectApi.delete(id);
      set({
        projects: get().projects.filter((p) => p.id !== id),
      });
    } catch (error) {
      console.error('Failed to delete project:', error);
      throw error;
    }
  },
}));
