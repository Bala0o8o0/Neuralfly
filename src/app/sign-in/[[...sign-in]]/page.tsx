/**
 * WHAT:   The sign-in page people land on before entering the workspace.
 * WHY:    Phase 2 door lock — the app is no longer open to anonymous visitors.
 * RUN:    Automatic at /sign-in (the [[...sign-in]] folder name lets Clerk
 *         handle its own sub-steps like email codes at the same URL).
 * TOKENS: 0 AI tokens. Clerk handles the actual login; we just show its widget.
 *
 * Beginner note: <SignIn /> is Clerk's ready-made login box (email, social
 * login, MFA...). AuthFrame gives it the NeuralFly HUD panel look.
 */
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";
import { neuralFlyClerkAppearance } from "@/lib/clerk-theme";
import { AuthFrame } from "@/components/AuthFrame";

export default function SignInPage() {
  return (
    <AuthFrame kicker="NeuralFly" title="Welcome to NeuralFly">
      {/* Suspense: Clerk's widget reads the URL at runtime (Next 16
          Cache Components rule) — this shows a tiny loading note first. */}
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading sign-in…</p>}>
        {/* appearance = NeuralFly obsidian+gold theme (src/lib/clerk-theme.ts) */}
        <SignIn appearance={neuralFlyClerkAppearance} />
      </Suspense>
    </AuthFrame>
  );
}
