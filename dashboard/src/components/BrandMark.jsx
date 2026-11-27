/** Sentinel pulse emblem paired with the brand name, matching the browser favicon. */
function BrandMark({ size = 'md' }) {
  const iconSize = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  const textClass =
    size === 'sm'
      ? 'text-sm font-medium text-neutral-400'
      : 'text-lg font-semibold text-white tracking-tight';

  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className={`${iconSize} shrink-0`}
      >
        <rect x="1" y="1" width="30" height="30" rx="8" fill="#0a0a0a" stroke="#262626" strokeWidth="1.5" />
        <path
          d="M5 17.5h4.5l3-7.5 4 12.5 3.5-8 2 3H27"
          stroke="#22c55e"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={textClass}>Sentinel</span>
    </span>
  );
}

export default BrandMark;
