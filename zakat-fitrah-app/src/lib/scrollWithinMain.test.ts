import { describe, expect, it, vi } from 'vitest';
import { scrollWithinMain } from './scrollWithinMain';

describe('scrollWithinMain', () => {
  it('scrolls the content pane without scrolling its ancestors', () => {
    const main = document.createElement('main');
    const target = document.createElement('div');
    main.append(target);
    main.scrollTop = 80;
    vi.spyOn(main, 'getBoundingClientRect').mockReturnValue({ top: 120 } as DOMRect);
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ top: 420 } as DOMRect);
    main.scrollTo = vi.fn();
    target.scrollIntoView = vi.fn();
    scrollWithinMain(target, 16);
    expect(main.scrollTo).toHaveBeenCalledWith({ top: 364, behavior: 'smooth' });
    expect(target.scrollIntoView).not.toHaveBeenCalled();
  });
});
