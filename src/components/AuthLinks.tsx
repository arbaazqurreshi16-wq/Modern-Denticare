"use client";

import Link from "next/link";
import { LogIn, UserRound } from "lucide-react";
import { supabaseEnabled } from "@/lib/supabase/config";
import { useUser } from "@/lib/supabase/session";

const link = "inline-flex min-h-11 items-center gap-1 rounded-lg px-3 font-medium hover:bg-mint-100";

export function AuthLinks({ mobile, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  const user = useUser();
  if (!supabaseEnabled || user === undefined) return null;
  const items = user
    ? [<Link key="a" href="/account" onClick={onNavigate} className={link}><UserRound aria-hidden className="size-4" /> Account</Link>]
    : [
        <Link key="l" href="/login" onClick={onNavigate} className={link}><LogIn aria-hidden className="size-4" /> Log in</Link>,
        <Link key="s" href="/signup" onClick={onNavigate} className={link}>Sign up</Link>,
      ];
  return mobile ? <li className="flex flex-wrap border-t border-mint-200 pt-2">{items}</li> : <div className="hidden items-center xl:flex">{items}</div>;
}
