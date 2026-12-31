/**
 * WHAT:   The create-account page for new users.
 * WHY:    Phase 2 multi-user support — each person gets their own login.
 *         (Their BYOK AI keys still stay in their own browser, never shared.)
 * RUN:    Automatic at /sign-up (linked from the sign-in box's "Sign up" link).
 * TOKENS: 0 AI tokens. Clerk handles sign-up; we just show its widget.
 */
import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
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
          Create your NeuralFly account
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          One account. Your AI keys stay in your browser.
        </p>
      </div>
      {/* Suspense: same Next 16 Cache Components rule as the sign-in page. */}
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading sign-up…</p>}>
        <SignUp />
      </Suspense>
    </main>
  );
}
