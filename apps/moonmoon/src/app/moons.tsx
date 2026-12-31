/** Two crescent moons: the Moon Moon Farm mark. */
export function Moons({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size * 1.6}
      height={size}
      viewBox="0 0 48 30"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M12 3a12 12 0 1 0 12 15A9.5 9.5 0 0 1 12 3z" />
      <path d="M33 3a12 12 0 1 0 12 15A9.5 9.5 0 0 1 33 3z" opacity="0.7" />
    </svg>
  );
}
