import { Box, Button, Center, Flex, Heading, Image, Spinner, Stack, Text } from '@chakra-ui/react';
import { Download, RotateCw } from 'lucide-react';
import { useCallback, useState } from 'react';
import { GlassCard } from '@/components/ui/GlassCard';
import { useFormQr } from '@/hooks/useForms';
import { toaster } from '@/lib/toaster';
import { getErrorMessage } from '@/services/api';
import { getFormQr } from '@/services/formService';
import type { FormListItem, QrFormat } from '@/types/form';

const FORMATS: { format: QrFormat; label: string; hint: string }[] = [
  { format: 'png', label: 'Download PNG', hint: 'for documents and screens' },
  { format: 'svg', label: 'Download SVG', hint: 'for print, sharp at any size' },
];

function toFileName(title: string, format: QrFormat): string {
  const name = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${name || 'form'}-qr.${format}`;
}

function saveFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the file.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function QRCodeCard({ form }: { form: FormListItem }) {
  const { data: preview, isError, isFetching, refetch } = useFormQr(form.id);
  const [downloading, setDownloading] = useState<QrFormat | null>(null);

  const download = async (format: QrFormat) => {
    setDownloading(format);
    try {
      saveFile(await getFormQr(form.id, format), toFileName(form.title, format));
    } catch (error) {
      toaster.error({ title: 'The QR code was not downloaded', description: getErrorMessage(error) });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <GlassCard interactive={false} p={{ base: '5', md: '8' }}>
      <Flex gap="8" direction={{ base: 'column', md: 'row' }} align={{ base: 'stretch', md: 'center' }}>
        {/* Always white: scanners need dark squares on a light background. */}
        <Center
          boxSize="64"
          alignSelf="center"
          flexShrink="0"
          bg="white"
          color="ink.900"
          borderWidth="1px"
          borderRadius="2xl"
          overflow="hidden"
        >
          {preview ? (
            <QRImage blob={preview} title={form.title} />
          ) : isError && !isFetching ? (
            <Stack align="center" gap="3" p="4" role="alert">
              <Text textStyle="sm" textAlign="center">
                The QR code could not be loaded.
              </Text>
              <Button
                size="sm"
                variant="outline"
                color="ink.900"
                _hover={{ bg: 'ink.100' }}
                onClick={() => void refetch()}
              >
                <RotateCw aria-hidden />
                Try again
              </Button>
            </Stack>
          ) : (
            <Box role="status">
              <Spinner aria-label="Loading the QR code" />
            </Box>
          )}
        </Center>
        <Stack gap="5" flex="1" minW="0">
          <Box>
            <Heading as="h2" size="xl">
              QR code
            </Heading>
            <Text color="fg.muted" mt="1">
              Put it on a receipt, a poster, or a table card. Scanning it opens the form. Try it with
              your own phone before you print.
            </Text>
          </Box>
          <Flex gap="3" wrap="wrap">
            {FORMATS.map(({ format, label, hint }) => (
              <Stack key={format} gap="1" flex="1 1 12rem">
                <Button
                  size="lg"
                  variant="outline"
                  loading={downloading === format}
                  loadingText={label}
                  disabled={downloading !== null}
                  onClick={() => void download(format)}
                >
                  <Download aria-hidden />
                  {label}
                </Button>
                <Text textStyle="xs" color="fg.muted" textAlign="center">
                  {hint}
                </Text>
              </Stack>
            ))}
          </Flex>
        </Stack>
      </Flex>
    </GlassCard>
  );
}

function QRImage({ blob, title }: { blob: Blob; title: string }) {
  // React runs the returned function when the image goes away or the file changes.
  const showBlob = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      const url = URL.createObjectURL(blob);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [blob],
  );
  return <Image ref={showBlob} alt={`QR code that opens ${title}`} boxSize="full" objectFit="contain" />;
}
