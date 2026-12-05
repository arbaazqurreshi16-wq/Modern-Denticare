"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/supabase/errors";
import { useUser } from "@/lib/supabase/session";
import { ButtonLink, buttonStyles } from "./ui";
import { SetupNotice } from "./SetupNotice";

export function AccountPanel() {
  const router = useRouter();
  const user = useUser();
  const client = getBrowserClient();
  const [admin, setAdmin] = useState(false);
  const [doctor, setDoctor] = useState(false);
  const [note, setNote] = useState("");
  const uid = user?.id;

  useEffect(() => {
    if (!client || !uid) return;
    void client
      .rpc("is_admin")
      .then(({ data }) => setAdmin(data === true), () => setAdmin(false));
    void client
      .rpc("is_approved_doctor")
      .then(({ data }) => setDoctor(data === true), () => setDoctor(false));
  }, [client, uid]);

  if (user === undefined) {
    return <p role="status">Loading...</p>;
  }

  if (!client) {
    return <SetupNotice />;
  }

  if (!user) {
    return (
      <div className="space-y-4">
        <p className="text-lg">You are not logged in.</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/login">Log in</ButtonLink>
        </div>
      </div>
    );
  }

  async function clearChats() {
    if (!confirm("Delete all your saved AYAN chats?")) return;
    try {
      const response = await fetch("/api/chat/history", { method: "DELETE" });
      setNote(
        response.ok
          ? "Your saved chats were deleted."
          : "Could not delete chats. Please try again."
      );
    } catch {
      setNote(friendlyError("Could not delete chats. Please try again."));
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <dl className="divide-y divide-mint-200 rounded-2xl border border-mint-200 px-5">
        <div className="py-3">
          <dt className="text-sm text-slate-body">Name</dt>
          <dd className="font-semibold">
            {String(user.user_metadata?.full_name ?? "Not set")}
          </dd>
        </div>
        <div className="py-3">
          <dt className="text-sm text-slate-body">Email</dt>
          <dd className="font-semibold break-all">{user.email}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/reviews#write">Write a review</ButtonLink>
        {admin && (
          <>
            <ButtonLink href="/admin/reviews" variant="secondary">
              Approve reviews
            </ButtonLink>
            <ButtonLink href="/admin/bookings" variant="secondary">
              Booking requests
            </ButtonLink>
            <ButtonLink href="/admin/analytics" variant="secondary">
              Chat analytics
            </ButtonLink>
            <ButtonLink href="/admin/doctors" variant="secondary">
              Manage doctors
            </ButtonLink>
          </>
        )}
        {doctor && (
          <ButtonLink href="/doctor" variant="secondary">
            Doctor workspace
          </ButtonLink>
        )}
        <button
          type="button"
          className={buttonStyles.secondary}
          onClick={() =>
            void client.auth
              .signOut()
              .catch(() => undefined)
              .then(() => {
                router.push("/");
                router.refresh();
              })
          }
        >
          Log out
        </button>
      </div>

      {!doctor && (
        <p>
          <Link href="/doctor" className="inline-flex min-h-11 items-center font-semibold text-leaf underline">
            Clinic doctor? Request access
          </Link>
        </p>
      )}

      <div className="rounded-2xl bg-mint-50 p-5">
        <h2 className="font-bold">Your saved chats</h2>
        <p className="mt-1 text-slate-body">
          AYAN remembers your chats while you are logged in. You can delete them
          at any time.{" "}
          <Link href="/privacy" className="underline">
            Privacy notice
          </Link>
        </p>
        <button
          type="button"
          onClick={clearChats}
          className="mt-3 min-h-11 font-semibold text-leaf underline"
        >
          Delete my saved chats
        </button>
        <p role="status" className="mt-1 font-semibold">
          {note}
        </p>
      </div>
    </div>
  );
}