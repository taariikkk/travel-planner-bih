type Credit = { author: string; license: string; url: string; licenseUrl?: string | null };
type Props = { label: string; credit: Credit; className?: string };

/**
 * "Photo: author, licence". With a known licence URL the author links the source and the licence links its text
 * (two links in one line); without it the whole line links the source, as imported Commons credits always did.
 */
export function PhotoCredit({ label, credit, className }: Props) {
  const licenseUrl = credit.licenseUrl && /^https:\/\//i.test(credit.licenseUrl) ? credit.licenseUrl : null;
  if (!licenseUrl) {
    return <a className={className} href={credit.url} target="_blank" rel="noreferrer">{label}: {credit.author}, {credit.license}</a>;
  }
  return (
    <span className={className}>
      {label}: <a href={credit.url} target="_blank" rel="noreferrer">{credit.author}</a>,{" "}
      <a href={licenseUrl} target="_blank" rel="noreferrer license">{credit.license}</a>
    </span>
  );
}
