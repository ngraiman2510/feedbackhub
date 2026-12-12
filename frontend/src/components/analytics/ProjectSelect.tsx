import { NativeSelect } from '@chakra-ui/react';
import { FormField } from '@/components/ui/FormField';
import type { Project } from '@/types/project';

export interface ProjectSelectProps {
  /** Null selects `emptyOption`. */
  value: Project | null;
  projects: Project[];
  onChange: (projectId: number | null) => void;
  /** Adds a first choice that stands for no project. */
  emptyOption?: string;
  /** The account has more projects than `projects` holds. */
  hasMore?: boolean;
  label?: string;
}

export function ProjectSelect({
  value,
  projects,
  onChange,
  emptyOption,
  hasMore = false,
  label = 'Project',
}: ProjectSelectProps) {
  // A project from a link can be older than the ones in the list.
  const isListed = !value || projects.some(({ id }) => id === value.id);
  const options = isListed ? projects : [value, ...projects];
  return (
    <FormField
      label={label}
      hint={hasMore ? `Shows your ${projects.length} newest projects.` : undefined}
    >
      <NativeSelect.Root>
        <NativeSelect.Field
          value={value?.id ?? ''}
          onChange={({ target }) => onChange(target.value ? Number(target.value) : null)}
        >
          {emptyOption && <option value="">{emptyOption}</option>}
          {options.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </NativeSelect.Field>
        <NativeSelect.Indicator />
      </NativeSelect.Root>
    </FormField>
  );
}
