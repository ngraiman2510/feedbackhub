import { RotateCw } from 'lucide-react';
import { MotionButton } from '@/components/ui/motion';
import { useRetrySentiment } from '@/hooks/useSentiment';

export interface RetrySentimentButtonProps {
  projectId: number;
}

/** Analyzes every failed item in the project again, not only the ones on screen. */
export function RetrySentimentButton({ projectId }: RetrySentimentButtonProps) {
  const { mutate, isPending } = useRetrySentiment(projectId);
  return (
    <MotionButton
      type="button"
      variant="outline"
      whileHover={isPending ? undefined : { y: -1 }}
      whileTap={isPending ? undefined : { scale: 0.98 }}
      loading={isPending}
      loadingText="Retrying sentiment"
      onClick={() => mutate()}
    >
      <RotateCw aria-hidden />
      Retry failed sentiment
    </MotionButton>
  );
}
