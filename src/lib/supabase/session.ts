import { useSyncExternalStore } from "react";
import type { User } from "@supabase/supabase-js";
import { getBrowserClient } from "./client";

/** undefined = still checking, null = signed out. */
let current: User | null | undefined;
const listeners = new Set<() => void>();
let started = false;

const set = (user: User | null) => {
  current = user;
  listeners.forEach((l) => l());
};

function start() {
  if (typeof window === "undefined" || started) return;
  started = true;
  const client = getBrowserClient();
  if (!client) return set(null);
  void client.auth.getSession().then(({ data }) => set(data.session?.user ?? null));
  client.auth.onAuthStateChange((_event, session) => set(session?.user ?? null));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

const getSnapshot = () => current;
const getServerSnapshot = () => undefined;

export const useUser = () =>
  useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);