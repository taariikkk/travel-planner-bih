// The drawings of this page find what React has rendered by `data-part`.

export const all = <T extends Element>(root: ParentNode, part: string) => Array.from(root.querySelectorAll<T>(`[data-part="${part}"]`));

export function one<T extends Element>(root: ParentNode, part: string): T {
  const [found] = all<T>(root, part);
  if (!found) throw new Error(`There is no "${part}" to draw`);
  return found;
}

export const px = (value: number) => `${value.toFixed(1)}px`;
