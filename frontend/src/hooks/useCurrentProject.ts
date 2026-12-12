import { useContext, useEffect } from 'react';
import { CurrentProjectContext } from '@/context/CurrentProjectContext';

/**
 * Shows the project navigation on pages whose URL has no project id (/forms/:formId/... and
 * /feedback/:feedbackId). Pass the `project_id` of the loaded item, or undefined while it loads.
 */
export function useCurrentProject(projectId: number | undefined): void {
  const setProjectId = useContext(CurrentProjectContext)?.setProjectId;

  useEffect(() => {
    if (!setProjectId || projectId === undefined) return;
    setProjectId(projectId);
    return () => setProjectId(null);
  }, [projectId, setProjectId]);
}
