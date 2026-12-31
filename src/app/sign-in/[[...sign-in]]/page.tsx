/**
 * WHAT:   The sign-in page people land on before entering the workspace.
 * WHY:    Phase 2 door lock — the app is no longer open to anonymous visitors.
 * RUN:    Automatic at /sign-in (the [[...sign-in]] folder name lets Clerk
 *         handle its own sub-steps like email codes at the same URL).
 * TOKENS: 0 AI tokens. Clerk handles the actual login; we just show its widget.
 *
 * Beginner note: <SignIn /> is Clerk's ready-made login box (email, social
 * login, MFA...). Our heading/logo around it keep the NeuralFly look.
 */
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-black px-4 py-10 text-center">
      <img
        src="/neuralfly-logo.png"
        alt="NeuralFly"
        className="h-16 w-16 object-contain"
        draggable={false}
      />
      <div>
        <h1 className="text-xl font-semibold text-zinc-100">
          Welcome to NeuralFly
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Sign in to open your personal AI workspace.
        </p>
      </div>
      {/* Suspense: Clerk's widget reads the URL at runtime (Next 16
          Cache Components rule) — this shows a tiny loading note first. */}
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading sign-in…</p>}>
        <SignIn />
      </Suspense>
    </main>
  );
}
