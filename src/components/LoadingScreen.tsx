"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";

interface LoadingScreenProps {
  visible: boolean;
}

export function LoadingScreen({ visible }: LoadingScreenProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="nf-loader"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07080b]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-5"
          >
            <div className="relative h-16 w-16 overflow-hidden rounded-2xl border border-white/15 bg-black p-2 shadow-2xl shadow-red-950/30">
              <Image
                src="/neuralfly-logo.png"
                alt="NeuralFly"
                width={64}
                height={64}
                className="h-full w-full object-contain"
                priority
                draggable={false}
              />
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <h1 className="font-display text-lg font-semibold tracking-[0.22em] text-white">
                NEURALFLY
              </h1>
              <p className="font-mono text-[11px] tracking-[0.14em] text-zinc-500 uppercase">
                Initializing 3D Core
              </p>
            </div>

            <div className="h-[2px] w-40 overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "100%" }}
                transition={{
                  repeat: Infinity,
                  duration: 1.2,
                  ease: "easeInOut",
                }}
                className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-red-500 to-transparent"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
