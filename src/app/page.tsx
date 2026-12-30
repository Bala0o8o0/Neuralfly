"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { NeuralFlyWorkspace } from "@/components/NeuralFlyWorkspace";
import Image from "next/image";
export default function Home() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      <AnimatePresence>
        {loading && (
          <motion.div
            key="nf-splash"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black select-none"
          >
            {/* Pure black logo-only loading screen — zero text */}
            <div className="relative flex h-[min(56vw,260px)] w-[min(56vw,260px)] items-center justify-center">
              <img
                src="/neuralfly-logo.png"
                alt="NeuralFly"
                draggable={false}
                className="nf-logo-main relative z-10 h-full w-full object-contain"
              />
              <img
                src="/neuralfly-logo.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="nf-glitch-r pointer-events-none absolute inset-0 z-20 h-full w-full object-contain opacity-0"
              />
              <img
                src="/neuralfly-logo.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="nf-glitch-c pointer-events-none absolute inset-0 z-30 h-full w-full object-contain opacity-0"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <NeuralFlyWorkspace />

      {/* Mobile warning: the workspace needs a desktop-sized screen */}
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-black px-6 text-center lg:hidden">
        <img
          src="/neuralfly-logo.png"
          alt="NeuralFly"
          draggable={false}
          className="h-28 w-28 object-contain"
        />
        <div className="max-w-xs space-y-2">
          <p className="font-display text-lg font-semibold text-amber-300">
            NeuralFly is not supported on mobile
          </p>
          <p className="text-sm leading-relaxed text-zinc-400">
            Please open NeuralFly on a laptop or desktop computer for the best
            experience.
          </p>
        </div>
      </div>
    </>
  );
}
