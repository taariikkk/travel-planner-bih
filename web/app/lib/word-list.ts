// Lists in a sentence: "rijeka, kultura i vino", "rivers, culture, and wine".
// No runtime imports here: node's test runner loads this file as it is.

export type ListCopy = { readonly conjunction: string; readonly usesSerialComma: boolean };

/** Every item with what stands around it, for a list whose words are drawn one by one. A space belongs after each but the last. */
export function listWords<T>(items: readonly T[], { conjunction, usesSerialComma }: ListCopy): { item: T; before: string; after: string }[] {
  return items.map((item, index) => {
    const last = index === items.length - 1;
    const beforeLast = index === items.length - 2;
    return {
      item,
      before: last && index > 0 ? `${conjunction} ` : "",
      after: last || (beforeLast && !(usesSerialComma && items.length > 2)) ? "" : ",",
    };
  });
}
