import type { ReactNode } from "react";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
);
export const LinkIcon = () => <Icon><path d="M10 14a4.500 4.500 0 0 0 6.400 0l3.200-3.200a4.500 4.500 0 0 0-6.400-6.400L12 5.600M14 10a4.500 4.500 0 0 0-6.400 0l-3.200 3.200a4.500 4.500 0 0 0 6.400 6.400l1.200-1.200" /></Icon>;
export const CheckIcon = () => <Icon><path d="m5 12.500 4.500 4.500L19 7.500" /></Icon>;
export const RefreshIcon = () => <Icon><path d="M20 11a8 8 0 0 0-14.300-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14.300 4l1.700-2M20 20v-5h-5" /></Icon>;
export const TrashIcon = () => <Icon><path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5" /></Icon>;
export const GearIcon = () => <Icon><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.700" /><circle cx="8" cy="17" r="2.700" /></Icon>;
export const LogOutIcon = () => <Icon><path d="M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8M10 12h10M16.500 8.500 20 12l-3.500 3.500" /></Icon>;
export const LockIcon = () => <Icon><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icon>;

/** Sitenin işareti: ipi takılmayı bekleyen bir fiyat etiketi. */
export const TagMark = () => (
  <svg className="mark" viewBox="0 0 26 26" aria-hidden>
    <path d="M3 11 12 2h10a2 2 0 0 1 2 2v10l-9 9a2 2 0 0 1-3 0L3 14a2 2 0 0 1 0-3Z" fill="#d1371c" /><circle cx="18.500" cy="7.500" r="2.300" fill="#ffd83d" />
  </svg>
);
