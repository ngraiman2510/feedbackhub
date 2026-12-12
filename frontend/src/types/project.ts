import type { FormPurpose } from '@/types';

export interface Project {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface ProjectCreate {
  name: string;
  description?: string | null;
  logo_url?: string | null;
  is_public?: boolean;
}

/** Fields left out stay unchanged. `null` clears the description or logo. */
export interface ProjectUpdate extends Partial<ProjectCreate> {
  slug?: string;
}

export interface PublicProjectForm {
  title: string;
  description: string | null;
  slug: string;
  purpose: FormPurpose;
}

export interface PublicReview {
  id: number;
  rating: number;
  comment: string;
  reviewer_name: string | null;
  created_at: string;
}

/** What visitors see at /p/:slug, without logging in. */
export interface PublicProject {
  name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  forms: PublicProjectForm[];
  /** Approved reviews only, newest first, at most 50. */
  reviews: PublicReview[];
}
