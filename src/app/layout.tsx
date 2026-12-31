import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Chakra_Petch, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600"],
});

const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "NeuralFly — Personal AI Workspace",
  description: "Bring-Your-Own-Key AI Assistant Workspace",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${chakraPetch.variable} ${jetbrainsMono.variable} h-full`}
    >
      <body className="h-full w-full bg-black font-sans text-zinc-100 antialiased">
        {/* Clerk login provider (Phase 2): makes sign-in state available
            everywhere. Keys come from env vars — see .env.local.example. */}
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          appearance={{ variables: { colorPrimary: "#eab308" } }}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
