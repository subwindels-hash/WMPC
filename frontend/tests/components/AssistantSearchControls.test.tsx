import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AssistantSearchControls, { assistantHistoryText } from '@/components/aiAgent/AssistantSearchControls';
import { analyze } from '../a11y/harness';

const controls = [
  { key: 'subject', label: 'Subject: Samsung phones', editCommand: 'Find Samsung phones' },
  { key: 'budget', label: 'Budget: NGN 0–200000', removeCommand: 'Remove budget filter', editCommand: 'Set budget to ' },
  { key: 'city', label: 'Vendor location: Lagos', removeCommand: 'Remove location filter', editCommand: 'Change city to ' },
  { key: 'verified', label: 'Verified vendors only', removeCommand: 'Remove verification filter' },
];

describe('visible editable search requirements', () => {
  it('separates editing from running a filter removal and is accessible', async () => {
    const onRefine = vi.fn(), onEdit = vi.fn();
    const { container } = render(<AssistantSearchControls controls={controls} onRefine={onRefine} onEdit={onEdit} />);
    expect(screen.getByRole('region', { name: 'Active search filters' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Budget: NGN 0–200000' }));
    expect(onEdit).toHaveBeenCalledWith('Set budget to ');
    expect(onRefine).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Vendor location: Lagos' }));
    expect(onRefine).toHaveBeenCalledExactlyOnceWith('Remove location filter');
    expect(screen.getByText(/Vendor location is not delivery coverage/)).toBeInTheDocument();
    expect(await analyze(container)).toEqual([]);
  });
  it('prevents filter changes while a request is pending', () => {
    const onRefine = vi.fn();
    render(<AssistantSearchControls controls={controls} disabled onRefine={onRefine} onEdit={vi.fn()} />);
    const button = screen.getByRole('button', { name: 'Remove Verified vendors only' });
    expect(button).toBeDisabled(); fireEvent.click(button); expect(onRefine).not.toHaveBeenCalled();
  });
  it('retains numbered source identities when long answers are truncated for anonymous history', () => {
    const sources = '\n\nListings shown:\n1. Samsung A — /products/1\n2. Tecno B — /products/2';
    const text = assistantHistoryText('A long grounded answer. '.repeat(120) + sources);
    expect(text.length).toBeLessThanOrEqual(1000);
    expect(text).toContain('2. Tecno B — /products/2');
    expect(assistantHistoryText('Short answer')).toBe('Short answer');
  });
  it('does not add a filter panel to a non-shopping answer', () => {
    render(<AssistantSearchControls onRefine={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('bounded history keeps complete evidence', () => {
  it('keeps every numbered identity with long listing names and a disclosed interpretation', () => {
    const interpretation = 'Interpreted filter changes: ' + JSON.stringify({ brand: 'Fairphone', excludedTerms: ['brand one', 'brand two', 'brand three'] });
    const sources = Array.from({ length: 10 }, (_, i) => `${i + 1}. ${'Long listing title '.repeat(30)} — /products/${i + 1}`).join('\n');
    const compact = assistantHistoryText(interpretation + '\n' + 'Explanation. '.repeat(200) + '\n\nListings shown:\n' + sources);
    expect(compact.length).toBeLessThanOrEqual(1000);
    expect(compact).toContain(interpretation + '\n');
    for (let i = 1; i <= 10; i++) expect(compact).toMatch(new RegExp(`^${i}\\. .+ — /products/${i}$`, 'm'));
  });
});
