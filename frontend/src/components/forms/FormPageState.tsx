import { FileQuestion } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { GradientButton } from '@/components/ui/GradientButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { getErrorCode } from '@/services/api';

interface FormPageStateProps {
  /** Null when the address has no valid id. */
  id: number | null;
  /** What is being loaded. */
  resource: 'form' | 'project';
  error: unknown;
  isFetching: boolean;
  onRetry: () => void;
}

/** What to show while there is no data: loading, not found, or an error with a retry button. */
export function FormPageState({ id, resource, error, isFetching, onRetry }: FormPageStateProps) {
  if (id === null || getErrorCode(error) === 'NOT_FOUND') {
    return (
      <EmptyState
        icon={<FileQuestion />}
        title={`This ${resource} could not be found`}
        description="It may have been deleted, or it may belong to another account."
        action={
          <GradientButton asChild>
            <Link to="/projects">Go to your projects</Link>
          </GradientButton>
        }
      />
    );
  }
  if (!error) return <LoadingState label={`Loading the ${resource}`} />;
  return (
    <ErrorState
      title={`The ${resource} could not be loaded`}
      error={error}
      onRetry={onRetry}
      isRetrying={isFetching}
    />
  );
}
