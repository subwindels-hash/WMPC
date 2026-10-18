import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import RfqRequest from '@/components/marketplace-home/RfqRequest';

describe('RfqRequest', () => {
  beforeEach(() => window.localStorage.clear());

  it('is a collapsible section titled RFQ · Request for Quotation', () => {
    const { container } = render(<RfqRequest />);
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(details?.open).toBe(false);
    expect(screen.getByText('RFQ · Request for Quotation')).toBeTruthy();
  });

  it('lists the four benefits and every request field', () => {
    render(<RfqRequest />);
    expect(screen.getByText('Need Something Custom?')).toBeTruthy();
    expect(screen.getByText('Matched to eligible published suppliers')).toBeTruthy();
    expect(screen.getByText('No obligation — request as many quotes as you like')).toBeTruthy();
    for (const label of ['Product name', 'Description', 'Quantity', 'Target price (₦)', 'Delivery location', 'Deadline', 'Specifications']) {
      expect(screen.getByLabelText(new RegExp(`^${label.replace(/[()₦]/g, c => `\\${c}`)}`))).toBeTruthy();
    }
  });

  it('saves the draft on this device when Save request draft is pressed', () => {
    render(<RfqRequest />);
    fireEvent.change(screen.getByLabelText(/Product name/), { target: { value: 'Ankara fabric' } });
    fireEvent.change(screen.getByLabelText(/^Quantity/), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save request draft' }));

    const saved = JSON.parse(window.localStorage.getItem('wmpc-rfq-draft') ?? '{}');
    expect(saved.productName).toBe('Ankara fabric');
    expect(saved.quantity).toBe('50');
    expect(screen.getByText('Draft saved on this device.')).toBeTruthy();
  });
});
