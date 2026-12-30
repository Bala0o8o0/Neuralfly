"use client";

import { useCallback, useMemo, useState } from "react";
import { Renderer } from "@openuidev/react-lang";
import { OpenUIActionContext, openuiLibrary } from "@/lib/openui/library";

/** Strip wrapping code fences that some models add around OpenUI Lang. */
export function normalizeOpenUI(text: string): string {
  return text
    .replace(/^```(?:openui|text|txt|markdown|md)?\s*\n?/i, "")
    .replace(/\n?```\s*$/, "")
    .trim();
}

/** True when the text starts like an OpenUI Lang program (e.g. "root = Stack([...])"). */
export function looksLikeOpenUI(text: string): boolean {
  return /^\s*[A-Za-z_$][\w$]*\s*=/.test(normalizeOpenUI(text));
}

type OpenUIReplyProps = {
  content: string;
  streaming: boolean;
  onAsk: (text: string) => void;
};

/**
 * Renders an assistant reply made of OpenUI parts.
 * If the model text is not valid OpenUI Lang, it falls back to plain text
 * so the answer is never lost.
 */
export function OpenUIReply({ content, streaming, onAsk }: OpenUIReplyProps) {
  const [parseFailed, setParseFailed] = useState(false);
  const actions = useMemo(() => ({ ask: onAsk }), [onAsk]);

  const handleParseResult = useCallback(
    (result: { meta?: { errors?: Array<{ code?: string; severity?: string }> } } | null) => {
      const errors = result?.meta?.errors ?? [];
      const fatal = errors.some(
        (e) =>
          (e.code === "parse-failed" || e.code === "no-root") &&
          e.severity !== "warning"
      );
      setParseFailed(fatal);
    },
    []
  );

  const showFallback = parseFailed && !streaming;
  const source = normalizeOpenUI(content);

  if (showFallback) {
    return <p className="whitespace-pre-wrap">{source}</p>;
  }

  return (
    <OpenUIActionContext.Provider value={actions}>
      <div className="nf-openui min-w-[220px] max-w-full">
        <Renderer
          library={openuiLibrary}
          response={source}
          isStreaming={streaming}
          onParseResult={handleParseResult}
        />
      </div>
    </OpenUIActionContext.Provider>
  );
}
