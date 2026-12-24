import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export type ButtonVariant = "primary" | "secondary" | "ghost";

export function ActionLink({
  to,
  children,
  variant = "primary",
  className = "",
  onClick,
}: {
  to: string;
  children: ReactNode;
  variant?: ButtonVariant;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <Link className={`button button--${variant} ${className}`} to={to} onClick={onClick}>
      {children}
    </Link>
  );
}

