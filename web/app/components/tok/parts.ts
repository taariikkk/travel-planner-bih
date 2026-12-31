// The drawings that run past React find what it has rendered by `data-part`.

export const all = <T extends Element>(root: ParentNode, part: string) => Array.from(root.querySelectorAll<T>(`[data-part="${part}"]`));

export function one<T extends Element>(root: ParentNode, part: string): T {
  const [found] = all<T>(root, part);
  if (!found) throw new Error(`There is no "${part}" to draw`);
  return found;
}

export const px = (value: number) => `${value.toFixed(1)}px`;

/** Sets attributes of SVG parts and styles of the others, past React and only when they are different. */
export function createWriter() {
  const written = new WeakMap<Element, Map<string, string>>();
  return (element: SVGElement | HTMLElement, name: string, value: string) => {
    let known = written.get(element);
    if (!known) written.set(element, (known = new Map()));
    if (known.get(name) === value) return;
    known.set(name, value);
    if (element instanceof SVGElement) element.setAttribute(name, value);
    else element.style.setProperty(name, value);
  };
}
