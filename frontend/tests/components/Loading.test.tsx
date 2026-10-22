import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import Loading from '@/components/ui/Loading';
import LoadingScreen from '@/app/loading';
import { expectNoAxeViolations } from '../a11y/harness';

describe('WMPC branded loading screen', () => {
  it('shows an accessible compact loader with a static WMPC centre and independent ring', () => {
    const { container } = render(<Loading size="sm" text="Loading orders" />);

    expect(screen.getByRole('status', { name: 'Loading orders' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('WMPC')).toBeInTheDocument();
    expect(container.querySelector('.wmpc-loader__ring--sm')).toBeInTheDocument();
    expect(container.querySelector('.wmpc-loader__spinner')).toBeInTheDocument();
    expect(container.querySelector('.wmpc-loader__spinner')?.parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('uses WMPC lettering and the tagline for the full-screen startup variant', () => {
    const { container } = render(<Loading fullScreen tagline />);

    expect(screen.getByText('WMPC')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('WINDELS Marketplace Community')).toBeInTheDocument();
    expect(container.querySelector('.wmpc-loader__fullscreen')).toBeInTheDocument();
    expect(container.querySelector('.wmpc-loader__ring--hero')).toBeInTheDocument();
  });

  it('registers the branded loader at the root navigation boundary', () => {
    render(<LoadingScreen />);
    expect(screen.getByRole('status', { name: 'Preparing your marketplace…' })).toBeInTheDocument();
    expect(screen.getByText('WMPC')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('has no rendered WCAG A/AA violations in compact and full-screen variants', async () => {
    await expectNoAxeViolations(<Loading size="sm" text="Loading products" />);
    await expectNoAxeViolations(<Loading fullScreen text="Preparing your marketplace…" tagline />);
  });

  it('uses lightweight rotation with a reduced-motion static fallback', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../../src/app/globals.css'), 'utf8');
    expect(css).toContain('@keyframes wmpc-loading-ring-rotate');
    expect(css).toContain('animation: wmpc-loading-ring-rotate 1.4s linear infinite');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.wmpc-loader__spinner \{[\s\S]*?animation: none;/);
    expect(css).toContain('to { transform: rotate(360deg); }');
  });
});
