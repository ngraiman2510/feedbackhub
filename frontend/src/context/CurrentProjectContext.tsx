import { createContext, useMemo, useState, type ReactNode } from 'react';

export interface CurrentProjectContextType {
  projectId: number | null;
  setProjectId: (projectId: number | null) => void;
}

export const CurrentProjectContext = createContext<CurrentProjectContextType | undefined>(
  undefined,
);

/** Holds the project for pages whose URL does not contain it, such as /forms/:formId/edit. */
export function CurrentProjectProvider({ children }: { children: ReactNode }) {
  const [projectId, setProjectId] = useState<number | null>(null);
  const value = useMemo(() => ({ projectId, setProjectId }), [projectId]);
  return <CurrentProjectContext.Provider value={value}>{children}</CurrentProjectContext.Provider>;
}
