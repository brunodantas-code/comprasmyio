import { createContext, useContext, type ReactNode } from "react";

const DisclosureGroupContext = createContext<boolean | null>(null);

/** A page-level disclosure owns section and record geometry without changing drafts. */
export function DisclosureGroup({ open, children }: { open: boolean; children: ReactNode }) {
  return <DisclosureGroupContext.Provider value={open}>{children}</DisclosureGroupContext.Provider>;
}

export function useDisclosureGroup() { return useContext(DisclosureGroupContext); }