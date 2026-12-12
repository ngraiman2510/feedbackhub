import { Center } from '@chakra-ui/react';
import { SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MeshBackground } from '@/components/layout/MeshBackground';
import { PageWrapper } from '@/components/layout/PageWrapper';
import { EmptyState } from '@/components/ui/EmptyState';
import { GradientButton } from '@/components/ui/GradientButton';

export default function NotFoundPage() {
  return (
    <PageWrapper title="Page not found" display="flex">
      <MeshBackground />
      <Center flex="1" p="6">
        <EmptyState
          icon={<SearchX />}
          title="Page not found"
          description="The link may be wrong, or the page may have been removed."
          action={
            <GradientButton asChild>
              <Link to="/">Go to FeedbackHub</Link>
            </GradientButton>
          }
        />
      </Center>
    </PageWrapper>
  );
}
