import { Textarea } from '@chakra-ui/react';
import { screen, waitFor } from '@testing-library/react';
import { act, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AnimatedInput } from '@/components/ui/AnimatedInput';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState } from '@/components/ui/ErrorState';
import { FormField } from '@/components/ui/FormField';
import { GradientButton } from '@/components/ui/GradientButton';
import { Pagination } from '@/components/ui/Pagination';
import { useColorMode } from '@/hooks/useColorMode';
import { getReturnTo } from '@/lib/returnTo';
import { toaster } from '@/lib/toaster';
import { renderWithProviders } from './renderWithProviders';

describe('form controls', () => {
  it('links the label, hint, and error to the input', () => {
    renderWithProviders(<AnimatedInput label="Email" hint="Work address" error="Required" />);
    const input = screen.getByLabelText('Email');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(/Required/);
    expect(input).toHaveAccessibleDescription(/Work address/);
  });

  it('labels other controls through FormField', () => {
    renderWithProviders(
      <FormField label="Comment">
        <Textarea />
      </FormField>,
    );
    expect(screen.getByRole('textbox', { name: 'Comment' })).toBeInTheDocument();
  });

  it('submits its form with GradientButton, but not while loading', async () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const { user } = renderWithProviders(
      <form onSubmit={onSubmit}>
        <GradientButton>Save</GradientButton>
        <GradientButton loading>Saving</GradientButton>
      </form>,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Saving/ })).toBeDisabled();
  });
});

describe('AnimatedList', () => {
  function GrowingList() {
    const [items, setItems] = useState(['one']);
    return (
      <>
        <button onClick={() => setItems(['one', 'two', 'three'])}>more</button>
        <AnimatedList>
          {items.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </AnimatedList>
      </>
    );
  }

  it('accepts no children', () => {
    renderWithProviders(<AnimatedList />);
    expect(screen.getByRole('list')).toBeEmptyDOMElement();
  });

  it('shows items that are added later', async () => {
    const { user } = renderWithProviders(<GrowingList />);
    await user.click(screen.getByRole('button', { name: 'more' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    await waitFor(() =>
      screen.getAllByRole('listitem').forEach((item) => expect(item).toHaveStyle({ opacity: 1 })),
    );
  });
});

describe('feedback states', () => {
  it('retries from ErrorState', async () => {
    const onRetry = vi.fn();
    const { user } = renderWithProviders(<ErrorState error={new Error('x')} onRetry={onRetry} />);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('names ConfirmDialog for screen readers and confirms', async () => {
    const onConfirm = vi.fn();
    const { user } = renderWithProviders(
      <ConfirmDialog
        open
        title="Delete project?"
        description="All its data goes with it."
        confirmLabel="Delete project"
        onConfirm={onConfirm}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByRole('alertdialog', { name: 'Delete project?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete project' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows toasts', async () => {
    renderWithProviders(<p>page</p>);
    act(() => {
      toaster.success({ title: 'Saved' });
    });
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('changes page', async () => {
    const onPageChange = vi.fn();
    const { user } = renderWithProviders(
      <Pagination page={1} pageSize={20} total={45} onPageChange={onPageChange} />,
    );
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('hides itself for a single page', () => {
    renderWithProviders(<Pagination page={1} pageSize={20} total={20} onPageChange={vi.fn()} />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});

describe('preferences and redirects', () => {
  function DarkButton() {
    const { colorMode, setPreference } = useColorMode();
    return <button onClick={() => setPreference('dark')}>{colorMode}</button>;
  }

  it('saves the color mode', async () => {
    const first = renderWithProviders(<DarkButton />);
    await first.user.click(screen.getByRole('button', { name: 'light' }));
    expect(document.documentElement).toHaveClass('dark');
    first.unmount();
    renderWithProviders(<DarkButton />);
    expect(screen.getByRole('button', { name: 'dark' })).toBeInTheDocument();
  });

  it.each(['//evil.test', 'https://evil.test', '/\\evil.test', 'javascript:alert(1)', 5])(
    'does not redirect to %s',
    (from) => {
      expect(getReturnTo({ from })).toBe('/dashboard');
    },
  );
});
