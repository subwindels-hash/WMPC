import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProductMediaInput from '@/components/products/ProductMediaInput';

vi.mock('@/lib/api', () => ({ default: { post: vi.fn() } }));

describe('ProductMediaInput', () => {
  it('adds a pasted photo link as a photo', () => {
    const onChange = vi.fn();
    render(<ProductMediaInput value={{ images: [], videos: [] }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Or paste a link'), { target: { value: 'https://cdn.example.com/a.jpg' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onChange).toHaveBeenCalledWith({ images: ['https://cdn.example.com/a.jpg'], videos: [] });
  });

  it('adds a pasted video link to the videos list', () => {
    const onChange = vi.fn();
    render(<ProductMediaInput value={{ images: [], videos: [] }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Link type'), { target: { value: 'video' } });
    fireEvent.change(screen.getByLabelText('Or paste a link'), { target: { value: 'https://cdn.example.com/v.mp4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onChange).toHaveBeenCalledWith({ images: [], videos: ['https://cdn.example.com/v.mp4'] });
  });

  it('refuses a link that is not http or https', () => {
    const onChange = vi.fn();
    render(<ProductMediaInput value={{ images: [], videos: [] }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Or paste a link'), { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows the first photo as the cover and lets the vendor remove a video', () => {
    const onChange = vi.fn();
    render(
      <ProductMediaInput
        value={{ images: ['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg'], videos: ['https://cdn.example.com/v.mp4'] }}
        onChange={onChange}
      />,
    );
    expect(screen.getByText('Cover')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove video 1' }));
    expect(onChange).toHaveBeenCalledWith({ images: ['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg'], videos: [] });
  });
});
