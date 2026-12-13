import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Compatibility, { matchVersion, type Matrix } from '@/components/licensing/Compatibility';
const matrix: Matrix = {
  rules: [
    { kind: 'PHP', min: '8.2', before: '8.10', status: 'TESTED' },
    { kind: 'PHP', min: '8.10.0', before: '9', status: 'UNSUPPORTED' },
    { kind: 'DEPENDENCY', name: 'curl', status: 'TESTED' },
  ],
  memoryMiB: 512,
};
describe('compatibility', () => {
  it.each([
    ['8.2', 'Tested'],
    ['8.2.0', 'Tested'],
    ['8.9.99', 'Tested'],
    ['8.10', 'Unsupported'],
    ['9.0', 'Unknown'],
    ['8.1', 'Unknown'],
    ['8.x', 'Enter a numeric version'],
    ['', 'Unknown'],
  ])('checks %s numerically', (value, result) => {
    expect(matchVersion(matrix.rules.slice(0, 2), value)).toBe(result);
  });
  it('checks only on request, reports missing dependencies and clears local inputs', () => {
    render(<Compatibility matrix={matrix} version="1.2.3" />);
    fireEvent.click(screen.getByText(/Compatibility & requirements/));
    expect(screen.queryByLabelText('Your PHP')).toBeNull();
    fireEvent.click(screen.getByText('Check my setup'));
    fireEvent.change(screen.getByLabelText('Your PHP'), { target: { value: '8.10' } });
    expect(screen.getByText('Unsupported')).toBeVisible();
    fireEvent.click(screen.getByLabelText('Not installed'));
    expect(screen.getByText('Missing dependency')).toBeVisible();
    const ram = screen.getByLabelText('Your Memory (MiB)');
    fireEvent.change(ram, { target: { value: '511' } });
    expect(screen.getByText('Below minimum')).toBeVisible();
    fireEvent.change(ram, { target: { value: '512' } });
    expect(screen.getByText('Meets minimum')).toBeVisible();
    fireEvent.click(screen.getByText('Clear & close check'));
    fireEvent.click(screen.getByText('Check my setup'));
    expect(screen.getByLabelText('Your PHP')).toHaveValue('');
    expect(screen.getByLabelText('Not installed')).not.toBeChecked();
  });
  it('does not claim compatibility for a legacy release', () => {
    render(<Compatibility matrix={null} version="1.0.0" />);
    expect(screen.getByText(/have not been provided/)).toBeVisible();
  });
});
