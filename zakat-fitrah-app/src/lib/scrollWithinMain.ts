/** Scroll the page content without moving the app header or toolbar. */
export function scrollWithinMain(element: HTMLElement | null, offset = 0) {
  const container = element?.closest('main');
  if (!element || !container || typeof container.scrollTo !== 'function') return;
  const top = Math.max(0, container.scrollTop + element.getBoundingClientRect().top - container.getBoundingClientRect().top - offset);
  container.scrollTo({ top, behavior: 'smooth' });
}
