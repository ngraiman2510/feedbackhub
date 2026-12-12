import type { Page } from '@/types';
import type { Project, ProjectCreate, ProjectUpdate, PublicProject } from '@/types/project';
import api from './api';

export async function listProjects(page: number, pageSize: number): Promise<Page<Project>> {
  const { data } = await api.get<Page<Project>>('/projects', {
    params: { page, page_size: pageSize },
  });
  return data;
}

export async function getProject(projectId: number): Promise<Project> {
  const { data } = await api.get<Project>(`/projects/${projectId}`);
  return data;
}

export async function createProject(body: ProjectCreate): Promise<Project> {
  const { data } = await api.post<Project>('/projects', body);
  return data;
}

export async function updateProject(projectId: number, body: ProjectUpdate): Promise<Project> {
  const { data } = await api.put<Project>(`/projects/${projectId}`, body);
  return data;
}

export async function deleteProject(projectId: number): Promise<void> {
  await api.delete(`/projects/${projectId}`);
}

export async function getPublicProject(slug: string): Promise<PublicProject> {
  const { data } = await api.get<PublicProject>(`/public/projects/${encodeURIComponent(slug)}`);
  return data;
}
