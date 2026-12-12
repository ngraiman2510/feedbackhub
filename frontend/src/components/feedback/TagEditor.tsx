import { Button, chakra, Flex, Input, Text } from '@chakra-ui/react';
import { Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormField } from '@/components/ui/FormField';
import { LIMITS } from './labels';
import { TAG_ACTION_STYLE, TAG_STYLE } from './tagStyles';

const StyledLink = chakra(Link);

interface TagEditorProps {
  tags: string[];
  onChange: (tags: string[]) => void;
  /** Keeps the current tags while a change is being saved. */
  isSaving?: boolean;
  error?: string;
  /** Makes each tag a link. */
  getTagPath?: (tag: string) => string;
}

/** Splits on commas and checks each tag. Tags are compared ignoring case, like the API does. */
function addTags(tags: string[], text: string): { tags: string[]; error?: string } {
  const next = [...tags];
  for (const name of text.split(',').map((part) => part.trim())) {
    if (!name || next.some((tag) => tag.toLowerCase() === name.toLowerCase())) continue;
    if (name.length > LIMITS.tag) {
      return { tags, error: `Keep each tag to ${LIMITS.tag} characters or fewer.` };
    }
    next.push(name);
  }
  if (next.length > LIMITS.tagsPerItem) {
    return { tags, error: `An item can have up to ${LIMITS.tagsPerItem} tags.` };
  }
  return { tags: next };
}

export function TagEditor({ tags, onChange, isSaving = false, error, getTagPath }: TagEditorProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string>();

  const commitDraft = () => {
    if (isSaving || !draft.trim()) return;
    const result = addTags(tags, draft);
    setDraftError(result.error);
    if (result.error) return;
    setDraft('');
    if (result.tags.length > tags.length) onChange(result.tags);
  };

  const removeTag = (removed: string) => {
    onChange(tags.filter((tag) => tag !== removed));
    // The button that had focus is about to disappear.
    inputRef.current?.focus();
  };

  return (
    <Flex direction="column" gap="3">
      <FormField
        label="Tags"
        error={draftError ?? error}
        hint="Press Enter or use a comma to add a tag."
      >
        <Flex gap="2" w="full">
          <Input
            ref={inputRef}
            value={draft}
            // Not disabled while saving, because that would drop keyboard focus.
            readOnly={isSaving}
            autoComplete="off"
            placeholder="For example, billing"
            onChange={(event) => {
              setDraft(event.target.value);
              setDraftError(undefined);
            }}
            onBlur={commitDraft}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Enter' || event.key === ',') {
                // Enter would otherwise submit the form around this field.
                event.preventDefault();
                commitDraft();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            onClick={commitDraft}
            loading={isSaving}
            loadingText="Add"
            aria-label="Add tag"
          >
            <Plus aria-hidden />
            Add
          </Button>
        </Flex>
      </FormField>

      {tags.length > 0 && (
        <Flex as="ul" role="list" aria-label="Tags" listStyleType="none" wrap="wrap" gap="2">
          {tags.map((tag) => (
            <Flex as="li" key={tag} {...TAG_STYLE} pe="0">
              {getTagPath ? (
                <StyledLink
                  to={getTagPath(tag)}
                  title={`See all feedback tagged ${tag}`}
                  truncate
                  borderRadius="sm"
                  focusVisibleRing="outside"
                  _hover={{ color: 'brand.fg', textDecoration: 'underline' }}
                >
                  {tag}
                </StyledLink>
              ) : (
                <Text as="span" truncate>
                  {tag}
                </Text>
              )}
              <chakra.button
                type="button"
                aria-label={`Remove tag ${tag}`}
                disabled={isSaving}
                onClick={() => removeTag(tag)}
                display="inline-flex"
                alignItems="center"
                justifyContent="center"
                boxSize="6"
                ms="1"
                flexShrink="0"
                borderRadius="sm"
                color="fg.muted"
                _disabled={{ opacity: 0.5, cursor: 'default' }}
                {...TAG_ACTION_STYLE}
              >
                <X size={12} aria-hidden />
              </chakra.button>
            </Flex>
          ))}
        </Flex>
      )}
    </Flex>
  );
}

/** Tags that can't be changed, each linking to the inbox. */
export function TagLinks({ tags, getTagPath }: { tags: string[]; getTagPath: (tag: string) => string }) {
  return (
    <Flex as="ul" role="list" aria-label="Tags" listStyleType="none" wrap="wrap" gap="2">
      {tags.map((tag) => (
        <Flex as="li" key={tag} minW="0" maxW="full">
          <StyledLink to={getTagPath(tag)} {...TAG_STYLE} {...TAG_ACTION_STYLE}>
            <Text as="span" truncate>
              {tag}
            </Text>
          </StyledLink>
        </Flex>
      ))}
    </Flex>
  );
}
