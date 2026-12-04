"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import { friendlyError, isNetworkError } from "@/lib/supabase/errors";
import { buttonStyles } from "./ui";
import { SetupNotice } from "./SetupNotice";

const control =
  "mt-1 min-h-12 w-full rounded-xl border border-slate-500 bg-white px-4 py-2 font-normal";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const client = getBrowserClient();
  const signup = mode === "signup";

  useEffect(() => {
    setMounted(true);
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();

    setError("");
    setInfo("");

    if (signup && name.length < 2) {
      return setError("Please enter your name.");
    }
    if (password.length < 8) {
      return setError("Use a password of at least 8 characters.");
    }

    setBusy(true);
    try {
      if (signup) {
        const { data, error: failure } = await client.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
            emailRedirectTo: `${location.origin}/account`,
          },
        });

        if (failure) {
          return setError(
            isNetworkError(failure)
              ? friendlyError(
                  "We could not reach the sign-in service. Please try again in a moment."
                )
              : failure.message
          );
        }

        if (data.session) {
          return router.push("/account");
        }

        return setInfo(
          "Almost done. We sent a link to your email. Open it to confirm your account, then log in."
        );
      }

      const { error: failure } = await client.auth.signInWithPassword({
        email,
        password,
      });

      if (failure) {
        return setError(
          isNetworkError(failure)
            ? friendlyError(
                "We could not reach the sign-in service. Please try again in a moment."
              )
            : "Email or password is not correct, or the email is not confirmed yet."
        );
      }

      router.push("/account");
    } catch {
      setError(
        friendlyError(
          "We could not reach the sign-in service. Please try again in a moment."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  async function forgot(form: HTMLFormElement | null) {
    const email = String(new FormData(form ?? undefined).get("email") ?? "").trim();
    if (!client || !email) {
      return setError("Type your email first, then choose “Forgot password”.");
    }

    try {
      const { error: failure } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${location.origin}/account`,
      });
      if (isNetworkError(failure)) throw new Error("network");
      setError("");
      setInfo("If that email has an account, a reset link is on its way.");
    } catch {
      setError(
        friendlyError("We could not send the reset link. Please try again in a moment.")
      );
    }
  }

  if (!mounted) {
    return <p role="status">Loading...</p>;
  }

  if (!client) {
    return <SetupNotice />;
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-5">
      {signup && (
        <div>
          <label htmlFor="name" className="font-semibold">
            Your name
          </label>
          <input
            id="name"
            name="name"
            autoComplete="name"
            maxLength={60}
            className={control}
          />
        </div>
      )}

      <div>
        <label htmlFor="email" className="font-semibold">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className={control}
        />
      </div>

      <div>
        <label htmlFor="password" className="font-semibold">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete={signup ? "new-password" : "current-password"}
          minLength={8}
          className={control}
        />
      </div>

      {signup && (
        <p className="text-sm text-slate-body">
          By signing up you agree to the{" "}
          <Link href="/privacy" className="underline">
            privacy notice
          </Link>
          . We store your name, email, reviews and saved chats.
        </p>
      )}

      <p
        role="alert"
        className={
          error ? "rounded-xl bg-red-50 p-4 font-semibold text-red-800" : "sr-only"
        }
      >
        {error}
      </p>

      <p
        role="status"
        className={info ? "rounded-xl bg-mint-100 p-4 font-semibold" : "sr-only"}
      >
        {info}
      </p>

      <button
        type="submit"
        disabled={busy}
        className={`${buttonStyles.primary} disabled:opacity-60`}
      >
        {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
      </button>

      {!signup && (
        <button
          type="button"
          onClick={(e) => forgot(e.currentTarget.form)}
          className="min-h-11 text-left font-semibold text-leaf underline"
        >
          Forgot password?
        </button>
      )}

      <p>
        {signup ? "Already have an account?" : "New here?"}{" "}
        <Link
          href={signup ? "/login" : "/signup"}
          className="font-semibold text-leaf underline"
        >
          {signup ? "Log in" : "Sign up"}
        </Link>
      </p>
    </form>
  );
}