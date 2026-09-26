import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from '@wmpc/ui';

// ============================================================
// Shared component library button.
//
// Also the guard that the `@wmpc/ui` workspace alias resolves from the
// frontend test environment, the same way the app consumes it.
// ============================================================

describe('Button', () => {
  it('renders its label', () => {
    render(<Button>Place order</Button>);
    expect(screen.getByRole('button', { name: 'Place order' })).toBeInTheDocument();
  });

  it('defaults to type="button" so it cannot accidentally submit a form', () => {
    render(<Button>Place order</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('calls onClick when pressed', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Place order</Button>);

    await userEvent.click(screen.getByRole('button'));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled and inert while loading', async () => {
    // The double-submit guard: a second click during an in-flight order must
    // not reach the handler.
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Place order</Button>);

    const button = screen.getByRole('button');
    expect(button).toBeDisabled();

    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('does not fire when explicitly disabled', async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Place order</Button>);

    await userEvent.click(screen.getByRole('button'));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps its label visible while loading', () => {
    render(<Button loading>Place order</Button>);
    expect(screen.getByRole('button', { name: /Place order/ })).toBeInTheDocument();
  });

  it('styles variants from the design tokens rather than hard-coded colours', () => {
    const { rerender } = render(<Button variant="danger">Delete</Button>);
    expect(screen.getByRole('button')).toHaveStyle({
      backgroundColor: 'var(--wmpc-danger)',
    });

    rerender(<Button variant="primary">Save</Button>);
    expect(screen.getByRole('button')).toHaveStyle({
      backgroundColor: 'var(--wmpc-primary-600)',
    });
  });

  it('forwards arbitrary props such as aria-label', () => {
    render(<Button aria-label="Close dialog">×</Button>);
    expect(screen.getByRole('button', { name: 'Close dialog' })).toBeInTheDocument();
  });

  it('merges a caller className with the base class', () => {
    render(<Button className="w-full">Place order</Button>);
    const button = screen.getByRole('button');
    expect(button).toHaveClass('wmpc-button');
    expect(button).toHaveClass('w-full');
  });
});
