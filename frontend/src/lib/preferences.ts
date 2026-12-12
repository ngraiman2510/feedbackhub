// Choices kept in this browser. The color mode is saved by ColorModeContext.

// One entry per account, so people who share a browser do not change each other's choice.
const defaultProjectKey = (userId: number): string => `feedbackhub-default-project-${userId}`;

/** The project may have been deleted since it was saved, so check that it still exists. */
export function getDefaultProjectId(userId: number): number | null {
  const value = Number(localStorage.getItem(defaultProjectKey(userId)));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** Pass null to go back to opening the newest project. */
export function setDefaultProjectId(userId: number, projectId: number | null): void {
  if (projectId === null) localStorage.removeItem(defaultProjectKey(userId));
  else localStorage.setItem(defaultProjectKey(userId), String(projectId));
}
