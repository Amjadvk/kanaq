import type { SVGProps } from "react";

// One authored set: 24-unit grid, 1.6 stroke, round caps and joins.
const paths: Record<string, React.ReactNode> = {
  left: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  right: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  down: <path d="M5.5 9.5 12 16l6.5-6.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  check: <path d="M5 12.5 10 17.5 19 7" />,
  folio: (
    <>
      <path d="M4.5 5.5c2.6-.9 5.1-.6 7.5 1v12.5c-2.4-1.6-4.9-1.9-7.5-1z" />
      <path d="M19.5 5.5c-2.6-.9-5.1-.6-7.5 1v12.5c2.4-1.6 4.9-1.9 7.5-1z" />
    </>
  ),
  ledger: (
    <>
      <path d="M8 4.5v15" />
      <path d="M10 4.5v15" />
      <path d="M4.5 8.5h15M4.5 12.5h15M4.5 16.5h15" />
    </>
  ),
  accounts: (
    <>
      <rect x="3.5" y="6" width="17" height="12.5" rx="2" />
      <path d="M3.5 10h17M7 14.5h4" />
    </>
  ),
  more: (
    <>
      <path d="M4.5 7h15M4.5 12h15M4.5 17h9" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m15.5 15.5 4 4" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  message: <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z" />,
  phone: (
    <>
      <rect x="6.5" y="3" width="11" height="18" rx="2.5" />
      <path d="M10.5 18h3" />
    </>
  ),
  paste: (
    <>
      <path d="M9 4.5h6v3H9z" />
      <path d="M15 5.5h2a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 17 20.5H7A1.5 1.5 0 0 1 5.5 19V7A1.5 1.5 0 0 1 7 5.5h2" />
      <path d="M9 12h6M9 15.5h4" />
    </>
  ),
  pen: <path d="M14.5 5.5l4 4L9 19H5v-4z M12.5 7.5l4 4" />,
  flag: <path d="M6 20.5V4.5M6 5h10l-2 3.5 2 3.5H6" />,
  download: <path d="M12 4.5v11M7.5 11 12 15.5 16.5 11M5 19.5h14" />,
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </>
  ),
  refresh: <path d="M19 8.5A7.5 7.5 0 0 0 5.5 9M5 15.5A7.5 7.5 0 0 0 18.5 15M19 4.5v4h-4M5 19.5v-4h4" />,
  up: <path d="M12 19V5.5M6.5 11 12 5.5l5.5 5.5" />,
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  bolt: <path d="M13 3.5 5.5 13.5H12l-1 7 7.5-10H12z" />,
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 22, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
