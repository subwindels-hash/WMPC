// ============================================================
// SmartImage — optimizer routing and local-URI fallback.
//
// Remote URLs must go through next/image (optimizer, AVIF/WebP, srcset),
// while blob:/data: URIs (upload previews, QR codes) render a plain img
// because the optimizer cannot fetch them. Fill mode supplies a positioned
// sized wrapper; bare mode renders directly for callers with their own box.
// ============================================================
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';

const imageMock = vi.fn(({ src, alt, fill, className, onError }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    data-next-image="true"
    data-fill={fill ? 'true' : 'false'}
    src={typeof src === 'string' ? src : ''}
    alt={alt}
    className={className}
    onError={onError}
  />
));

vi.mock('next/image', () => ({ default: (props: unknown) => imageMock(props) }));

import SmartImage from '@/components/ui/SmartImage';

describe('SmartImage', () => {
  it('routes remote URLs through next/image with fill and a sized wrapper', () => {
    const { container } = render(<SmartImage src="/images/product.png" alt="Product" />);
    const wrapper = container.querySelector('span');
    expect(wrapper).toHaveClass('relative', 'block', 'h-full', 'w-full', 'overflow-hidden');
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('data-next-image', 'true');
    expect(img).toHaveAttribute('data-fill', 'true');
    expect(img).toHaveAttribute('src', '/images/product.png');
  });

  it('renders an https URL through the optimizer with the provided sizes hint', () => {
    render(<SmartImage src="https://cdn.example.test/photo.jpg" alt="Photo" sizes="200px" />);
    expect(imageMock).toHaveBeenCalledWith(expect.objectContaining({
      src: 'https://cdn.example.test/photo.jpg',
      sizes: '200px',
      fill: true,
    }));
  });

  it('falls back to a plain img for blob: URIs (upload previews)', () => {
    const { container } = render(<SmartImage src="blob:http://localhost/abc-123" alt="Preview" />);
    const img = container.querySelector('img');
    expect(img).not.toHaveAttribute('data-next-image');
    expect(img).toHaveAttribute('src', 'blob:http://localhost/abc-123');
  });

  it('falls back to a plain img for data: URIs (inline graphics/QR)', () => {
    const dataUri = 'data:image/png;base64,iVBORw0KGgo=';
    const { container } = render(<SmartImage src={dataUri} alt="QR" />);
    expect(container.querySelector('img')).toHaveAttribute('src', dataUri);
    expect(imageMock).not.toHaveBeenCalledWith(expect.objectContaining({ src: dataUri }));
  });

  it('bare mode renders next/image directly without the wrapper span', () => {
    const { container } = render(
      <div className="relative h-40 w-40">
        <SmartImage src="/images/cover.jpg" alt="Cover" bare />
      </div>,
    );
    expect(container.querySelector('span.relative.block')).toBeNull();
    expect(container.querySelector('img')).toHaveAttribute('data-next-image', 'true');
  });

  it('intrinsic mode passes explicit width/height without fill', () => {
    render(<SmartImage src="/images/logo.png" alt="Logo" fill={false} width={64} height={64} />);
    expect(imageMock).toHaveBeenCalledWith(expect.objectContaining({
      width: 64,
      height: 64,
      fill: false,
    }));
  });
});
