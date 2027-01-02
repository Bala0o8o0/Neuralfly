/**
 * WHAT:   The create-account page for new users.
 * WHY:    Phase 2 multi-user support — each person gets their own login.
 *         (Their BYOK AI keys still stay in their own browser, never shared.)
 * RUN:    Automatic at /sign-up (linked from the sign-in box's "Sign up" link).
 * TOKENS: 0 AI tokens. Clerk handles sign-up; we just show its widget.
 */
import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { neuralFlyClerkAppearance } from "@/lib/clerk-theme";
import { AuthFrame } from "@/components/AuthFrame";

export default function SignUpPage() {
  return (
    <AuthFrame kicker="NeuralFly" title="Create your NeuralFly account">
      {/* Suspense: same Next 16 Cache Components rule as the sign-in page. */}
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading sign-up…</p>}>
        {/* appearance = NeuralFly obsidian+gold theme (src/lib/clerk-theme.ts) */}
        <SignUp appearance={neuralFlyClerkAppearance} />
      </Suspense>
    </AuthFrame>
  );
}
