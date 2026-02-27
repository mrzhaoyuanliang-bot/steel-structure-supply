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

  // Debug
  useEffect(() => {
    if (Object.keys(context).length > 0) {
      console.log("🧠 [AI Context Updated]", context);
    }
  }, [context]);

  return <AiContext.Provider value={{ context, setContext }}>{children}</AiContext.Provider>;
}

export function useAiContext() {
  return useContext(AiContext);
}
