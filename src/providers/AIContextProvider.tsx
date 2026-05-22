"use client";

import { createContext, useContext, useState, useEffect } from "react";

interface AiContextType {
  context: Record<string, unknown>;
  setContext: (data: Record<string, unknown>) => void;
}

const AiContext = createContext<AiContextType>({
  context: {},
  setContext: () => {},
});

export function AiContextProvider({ children }: { children: React.ReactNode }) {
  const [context, setContext] = useState({});
  const debugContext = process.env.NEXT_PUBLIC_AI_CONTEXT_DEBUG === "true";

  useEffect(() => {
    if (debugContext && Object.keys(context).length > 0) {
      console.log("🧠 [AI Context Updated]", context);
    }
  }, [context, debugContext]);

  return <AiContext.Provider value={{ context, setContext }}>{children}</AiContext.Provider>;
}

export function useAiContext() {
  return useContext(AiContext);
}
