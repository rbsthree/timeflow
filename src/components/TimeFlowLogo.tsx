interface TimeFlowLogoProps {
  className?: string;
}

export function TimeFlowLogo({ className = 'h-7 w-7' }: TimeFlowLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect
        width="32"
        height="32"
        rx="8"
        className="fill-neutral-900 dark:fill-neutral-100"
      />
      <path
        d="M9.5 11.5H22.5M16 11.5V22"
        className="stroke-white dark:stroke-neutral-900"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="22" cy="19.5" r="2.75" className="fill-emerald-400 dark:fill-emerald-600" />
    </svg>
  );
}
