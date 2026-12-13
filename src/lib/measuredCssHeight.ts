/** Keep stacked sticky controls aligned without persisting measurements in document data. */
export function observeCssHeight(element: HTMLElement, scope: HTMLElement, property: `--${string}`) {
  const previous = scope.style.getPropertyValue(property);
  const priority = scope.style.getPropertyPriority(property);
  let active = true, written: string | undefined;
  const measure = () => {
    if (!active) return;
    const height = Math.ceil(element.getBoundingClientRect().height);
    if (!Number.isFinite(height) || height <= 0) return;
    const next = `${height}px`;
    if (scope.style.getPropertyValue(property) !== next) scope.style.setProperty(property, next);
    written = next;
  };
  measure();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
  observer?.observe(element);
  if (!observer) window.addEventListener('resize', measure);
  return () => {
    active = false; observer?.disconnect();
    if (!observer) window.removeEventListener('resize', measure);
    if (written !== undefined && scope.style.getPropertyValue(property) === written) {
      if (previous) scope.style.setProperty(property, previous, priority);
      else scope.style.removeProperty(property);
    }
  };
}
