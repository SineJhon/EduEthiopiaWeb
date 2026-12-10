import type { ReactNode } from "react";

export function SiteChrome({
  header,
  footer,
  children,
}: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="site-chrome-slot">{header}</div>
      {children}
      <div className="site-chrome-slot">{footer}</div>
    </>
  );
}
