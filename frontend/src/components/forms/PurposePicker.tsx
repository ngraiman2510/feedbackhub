import { Box, Center, chakra, Flex, Heading, Stack, Text } from '@chakra-ui/react';
import { ArrowRight } from 'lucide-react';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { GlassCard } from '@/components/ui/GlassCard';
import type { FormPurpose } from '@/types';
import { PURPOSE_ORDER, PURPOSES } from './formOptions';

interface PurposePickerProps {
  onChoose: (purpose: FormPurpose) => void;
}

export function PurposePicker({ onChoose }: PurposePickerProps) {
  return (
    <Stack as="section" aria-labelledby="purpose-heading" gap="5">
      <Box>
        <Heading as="h2" id="purpose-heading" size="xl">
          What is this form for?
        </Heading>
        <Text color="fg.muted" mt="1">
          This decides where the answers go. It can’t change after you create the form.
        </Text>
      </Box>
      <AnimatedList
        display="grid"
        gridTemplateColumns={{ base: 'minmax(0, 1fr)', lg: 'repeat(3, minmax(0, 1fr))' }}
        gap="5"
      >
        {PURPOSE_ORDER.map((purpose) => {
          const { label, description, outcome, icon: Icon } = PURPOSES[purpose];
          return (
            <GlassCard key={purpose} p="0" h="full">
              <chakra.button
                type="button"
                className="group"
                onClick={() => onChoose(purpose)}
                display="flex"
                flexDirection="column"
                gap="4"
                w="full"
                h="full"
                p="6"
                textAlign="start"
                borderRadius="2xl"
                cursor="pointer"
                focusVisibleRing="outside"
              >
                <Flex justify="space-between" align="center" w="full">
                  <Center boxSize="12" borderRadius="lg" bg="brand.muted" color="brand.fg">
                    <Icon size={24} aria-hidden />
                  </Center>
                  <Box
                    color="brand.fg"
                    transition="transform"
                    _groupHover={{ transform: 'translateX(4px)' }}
                  >
                    <ArrowRight size={20} aria-hidden />
                  </Box>
                </Flex>
                <Text as="span" fontFamily="heading" fontWeight="semibold" fontSize="xl">
                  {label}
                </Text>
                <Text as="span">{description}</Text>
                <Text as="span" color="fg.muted" textStyle="sm" mt="auto">
                  {outcome}
                </Text>
              </chakra.button>
            </GlassCard>
          );
        })}
      </AnimatedList>
    </Stack>
  );
}
