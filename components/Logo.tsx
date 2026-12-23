/** A step number inside the highlight ring. */
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13.5" fill="none" stroke="var(--mark)" strokeWidth="3.5" />
      <circle cx="16" cy="16" r="8" fill="var(--brand)" />
      <path d="M14 13.2 16.6 11.6V20.4" fill="none" stroke="var(--on-brand)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
