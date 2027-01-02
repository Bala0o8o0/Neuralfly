/**
 * WHAT:   Shared Clerk "appearance" (look & feel) for /sign-in and /sign-up.
 * WHY:    Matches NeuralFly's Mecha Hex-Core HUD modal fields: dark #050505
 *         input wells, crisp 10px borders, muted 11px labels, and the warm
 *         gold gradient CTA button.
 * RUN:    Imported automatically by the sign-in / sign-up pages. No command.
 * TOKENS: 0 AI tokens. Pure styling values, no logic.
 */
export const neuralFlyClerkAppearance = {
  variables: {
    colorPrimary: "#f5c443",
    colorNeutral: "#3f3f46",
    colorBackground: "transparent",
    colorInputBackground: "#050505",
    colorInputText: "#f4f4f5",
    colorText: "#f4f4f5",
    colorTextSecondary: "#a1a1aa",
    colorSuccess: "#10b981",
    colorDanger: "#f87171",
    colorWarning: "#f5c443",
    fontFamily: "var(--font-sans)",
    fontFamilyButtons: "var(--font-display)",
    borderRadius: "10px",
  },
  elements: {
    rootBox: { width: "100%", maxWidth: "100%", margin: "0" },
    cardBox: {
      width: "100%",
      background: "transparent",
      border: "none",
      borderRadius: "0",
      boxShadow: "none",
    },
    card: {
      background: "transparent",
      boxShadow: "none",
      borderRadius: "0",
      padding: "0",
    },
    headerTitle: {
      fontFamily: "var(--font-display)",
      fontWeight: 600,
      fontSize: "16px",
      color: "#f4f4f5",
    },
    headerSubtitle: { color: "#a1a1aa", fontSize: "12px" },
    socialButtonsBlockButton: {
      background: "#060608",
      border: "1px solid rgba(255, 255, 255, 0.14)",
      borderRadius: "10px",
      color: "#f4f4f5",
      minHeight: "40px",
      padding: "9px 14px",
      boxShadow: "none",
    },
    socialButtonsBlockButtonText: {
      color: "#f4f4f5",
      fontWeight: 500,
      fontSize: "12.5px",
    },
    lastAuthenticationStrategyBadge: { display: "none" },
    dividerRow: { color: "#71717a" },
    dividerLine: { background: "rgba(255, 255, 255, 0.1)" },
    dividerText: { color: "#71717a", background: "transparent", fontSize: "11px" },
    formFieldLabel: { color: "#a1a1aa", fontWeight: 500, fontSize: "11px" },
    formFieldInput: {
      background: "#050505",
      border: "1px solid rgba(255, 255, 255, 0.16)",
      borderRadius: "10px",
      color: "#f4f4f5",
      boxShadow: "none",
      padding: "9px 12px",
      minHeight: "38px",
      fontSize: "12.5px",
    },
    formFieldInputShowPasswordButton: {
      color: "#71717a",
    },
    otpCodeFieldInput: {
      background: "#050505",
      border: "1px solid rgba(255, 255, 255, 0.16)",
      borderRadius: "10px",
      color: "#f4f4f5",
    },
    identityPreview: {
      background: "#060608",
      border: "1px solid rgba(255, 255, 255, 0.14)",
      borderRadius: "10px",
    },
    identityPreviewText: { color: "#e4e4e7", fontSize: "12.5px" },
    identityPreviewEditButton: { color: "#f5c443" },
    formButtonPrimary: {
      background: "linear-gradient(135deg, #fde047 0%, #f5c443 50%, #eab308 100%)",
      color: "#020617",
      fontFamily: "var(--font-display)",
      fontWeight: 600,
      fontSize: "12px",
      borderRadius: "8px",
      minHeight: "36px",
      padding: "8px 16px",
      boxShadow: "0 2px 12px rgba(234, 179, 8, 0.3)",
      textTransform: "none",
    },
    formResendCodeLink: { color: "#f5c443", fontSize: "12px" },
    backLink: { color: "#a1a1aa", fontSize: "12px" },
    alertText: { fontSize: "12px" },
    footer: { background: "transparent", margin: "0", padding: "0" },
    footerAction: { margin: "0", padding: "12px 0 0", width: "100%" },
    footerActionText: { color: "#71717a", fontSize: "12px" },
    footerActionLink: { color: "#f5c443", fontWeight: 600, fontSize: "12px" },
  },
};
