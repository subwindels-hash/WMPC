/**
 * WMPC — accessibility tests for the shared primitives.
 *
 * These components are rendered thousands of times across the application, so
 * a defect in one of them is a defect everywhere. Each test below corresponds
 * to a failure that was actually present:
 *
 *  - `Input` rendered `htmlFor={undefined}` whenever the caller omitted `id`,
 *    which was 107 of the 152 labelled inputs in the app.
 *  - Error messages were visible but never linked to their field.
 *  - `Modal` declared `aria-modal` while leaving the dialog unnamed, focus on
 *    the trigger behind the overlay, and Tab free to wander the page.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expectNoAxeViolations } from './harness';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import { Input as UiInput, Select as UiSelect, Modal as UiModal } from '@wmpc/ui';

describe('Input (application primitive)', () => {
  it('associates its label without the caller supplying an id', async () => {
    render(<Input label="Email address" />);
    // getByLabelText resolves through the accessibility tree, so this fails
    // if the association is only visual.
    expect(screen.getByLabelText('Email address')).toBeInstanceOf(HTMLInputElement);
  });

  it('has no axe violations when the caller omits an id', async () => {
    await expectNoAxeViolations(<Input label="Email address" />);
  });

  it('still honours an explicit id', () => {
    render(<Input label="Postcode" id="postcode" />);
    expect(screen.getByLabelText('Postcode')).toHaveAttribute('id', 'postcode');
  });

  it('gives each instance a distinct id so labels do not collide', () => {
    render(
      <>
        <Input label="First name" />
        <Input label="Last name" />
      </>,
    );
    const first = screen.getByLabelText('First name');
    const last = screen.getByLabelText('Last name');
    expect(first.id).not.toBe(last.id);
  });

  it('links its error message to the field and marks it invalid', () => {
    render(<Input label="Email" error="Enter a valid email address" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email address');
  });

  it('announces the error when it appears rather than waiting for focus', () => {
    render(<Input label="Email" error="Enter a valid email address" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address');
  });

  it('is not marked invalid when there is no error', () => {
    render(<Input label="Email" />);
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid');
  });

  it('preserves a caller-supplied aria-describedby alongside the error', () => {
    render(
      <>
        <span id="hint">Use your work address</span>
        <Input label="Email" aria-describedby="hint" error="Required" />
      </>,
    );
    const description = screen.getByLabelText('Email').getAttribute('aria-describedby') ?? '';
    expect(description).toContain('hint');
    expect(description.split(' ').length).toBe(2);
  });
});

describe('design-system Input and Select', () => {
  it('labels an Input given neither id nor name', async () => {
    render(<UiInput label="Company" />);
    expect(screen.getByLabelText('Company')).toBeInstanceOf(HTMLInputElement);
  });

  it('labels a Select given neither id nor name', () => {
    render(<UiSelect label="Country" options={[{ value: 'ng', label: 'Nigeria' }]} />);
    expect(screen.getByLabelText('Country')).toBeInstanceOf(HTMLSelectElement);
  });

  it('links hint text to the Input', () => {
    render(<UiInput label="Phone" hint="Include the country code" />);
    expect(screen.getByLabelText('Phone')).toHaveAccessibleDescription('Include the country code');
  });

  it('links error text to the Select and marks it invalid', () => {
    render(<UiSelect label="Country" error="Choose a country" options={[{ value: 'ng', label: 'Nigeria' }]} />);
    const select = screen.getByLabelText('Country');
    expect(select).toHaveAttribute('aria-invalid', 'true');
    expect(select).toHaveAccessibleDescription('Choose a country');
  });

  it('has no axe violations', async () => {
    await expectNoAxeViolations(
      <form>
        <UiInput label="Company" hint="As registered" />
        <UiSelect label="Country" options={[{ value: 'ng', label: 'Nigeria' }]} />
      </form>,
    );
  });
});

describe('Modal', () => {
  const Harness = () => {
    const [open, setOpen] = useState(false);
    return (
      <div>
        <button type="button" onClick={() => setOpen(true)}>
          Open settings
        </button>
        <UiModal open={open} onClose={() => setOpen(false)} title="Settings">
          <button type="button">Save</button>
          <button type="button">Reset</button>
        </UiModal>
      </div>
    );
  };

  it('is announced with its title, not as an anonymous dialog', async () => {
    render(
      <UiModal open onClose={() => {}} title="Settings">
        <p>Body</p>
      </UiModal>,
    );
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
  });

  it('exposes the title as a heading', () => {
    render(
      <UiModal open onClose={() => {}} title="Settings">
        <p>Body</p>
      </UiModal>,
    );
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  });

  it('moves focus into the dialog when it opens', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Open settings' }));
    // The panel, not the Close button that comes first in DOM order: the
    // user should hear what they opened, not be parked on a way out of it.
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Settings' }));
  });

  it('restores focus to the trigger when it closes', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open settings' });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps Tab inside the dialog instead of letting it reach the page behind', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Open settings' }));

    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    const inside: Element[] = [dialog, ...['Save', 'Reset', 'Close'].map((name) => screen.getByRole('button', { name }))];
    // Tab through more times than there are controls; focus must never land
    // on the trigger behind the overlay.
    for (let i = 0; i < inside.length + 2; i++) {
      await user.tab();
      expect(inside).toContain(document.activeElement);
    }
  });

  it('cycles backwards from the dialog to the last control instead of leaving it', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Open settings' }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Reset' }));
  });

  it('has no axe violations', async () => {
    await expectNoAxeViolations(
      <UiModal open onClose={() => {}} title="Settings">
        <p>Choose how the dashboard behaves.</p>
        <button type="button">Save</button>
      </UiModal>,
    );
  });
});

describe('Button and Alert', () => {
  it('exposes buttons by their accessible name', () => {
    render(<Button>Save changes</Button>);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });

  it('has no axe violations for a button', async () => {
    await expectNoAxeViolations(<Button>Save changes</Button>);
  });

  it('has no axe violations for an alert', async () => {
    await expectNoAxeViolations(<Alert variant="error">Payment failed</Alert>);
  });
});
