// Reusable emblem. Use <Logo /> anywhere you want the TUCUSA emblem.
export function Logo({ size = 44, className = '' }) {
  return (
    <img
      src="/tucusa-logo.png"
      alt="TUCUSA emblem"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-full object-contain ${className}`}
    />
  )
}

// Faint decorative copy used as a page background. Position and size it with className.
export function Watermark({ className = '' }) {
  return (
    <img
      src="/tucusa-logo.png"
      alt=""
      aria-hidden="true"
      className={`pointer-events-none max-w-none select-none ${className}`}
    />
  )
}