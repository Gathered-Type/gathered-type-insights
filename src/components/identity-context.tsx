"use client";

import { createContext, useContext } from "react";
import type { Identity } from "@/config/identity";

export const IdentityContext = createContext<Identity | null>(null);

export function useIdentity() {
  const identity = useContext(IdentityContext);
  if (!identity) throw new Error("Dashboard identity provider is missing");
  return identity;
}
