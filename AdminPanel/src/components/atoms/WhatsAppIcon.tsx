import type { ReactNode, SVGProps } from "react";

export function WhatsAppIcon({
  width = 19,
  height = 19,
  ...props
}: SVGProps<SVGSVGElement>): ReactNode {
  return (
    <svg
      viewBox="0 0 24 24"
      width={width}
      height={height}
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <path
        d="M20.1 3.9A11.3 11.3 0 0 0 2.4 17.5L.8 23.2l5.9-1.5A11.3 11.3 0 0 0 20.1 3.9Z"
        fill="currentColor"
      />
      <path
        d="M8.2 6.7c-.2-.5-.5-.5-.8-.5h-.7c-.2 0-.6.1-.9.4-.3.4-1.1 1.1-1.1 2.7s1.2 3.1 1.3 3.3c.2.2 2.3 3.6 5.6 5 2.8 1.2 3.4 1 4 .9.6-.1 2-.8 2.3-1.6.3-.8.3-1.5.2-1.6-.1-.2-.3-.3-.7-.5l-2.3-1.1c-.4-.2-.6-.3-.9.2-.3.4-.8 1.1-1 1.3-.2.2-.4.3-.8.1-.4-.2-1.6-.6-3-1.9-1.1-1-1.9-2.3-2.1-2.7-.2-.4 0-.6.2-.8l.6-.7.4-.6c.2-.3.1-.5 0-.7l-1-2.4c-.3-.7-.6-.6-.8-.6h-.6Z"
        fill="white"
      />
    </svg>
  );
}
