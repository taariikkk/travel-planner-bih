// Puts the page behind a layer out of reach of the keyboard and of screen readers, when the layer is an element that
// stays where it is and so cannot be a modal `<dialog>`. No runtime imports: node's test runner loads this file as it is.

/** Everything beside `element` and beside its ancestors becomes inert. Returns the way back. */
export function inertOutside(element: HTMLElement): () => void {
  const changed: HTMLElement[] = [];
  const { body } = element.ownerDocument;
  for (let node = element; node !== body && node.parentElement; node = node.parentElement) {
    for (const sibling of node.parentElement.children as HTMLCollectionOf<HTMLElement>) {
      if (sibling === node || sibling.inert) continue;
      sibling.inert = true;
      changed.push(sibling);
    }
  }
  return () => {
    for (const sibling of changed) sibling.inert = false;
  };
}
