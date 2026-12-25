import type { FormEvent, ReactNode } from "react";

export function Form({
  onSubmit,
  children,
  className = "",
}: {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form className={className} noValidate onSubmit={onSubmit}>
      {children}
    </form>
  );
}
