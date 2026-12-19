"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type DesktopPaneKind = "lyrics" | "queue";

interface DesktopPaneContextValue {
  pane: DesktopPaneKind | null;
  togglePane: (pane: DesktopPaneKind) => void;
  closePane: () => void;
}

const DesktopPaneContext = createContext<DesktopPaneContextValue>({
  pane: null,
  togglePane: () => {},
  closePane: () => {},
});

export function useDesktopPane() {
  return useContext(DesktopPaneContext);
}

export function DesktopPaneProvider({ children }: { children: ReactNode }) {
  const [pane, setPane] = useState<DesktopPaneKind | null>(null);
  const togglePane = useCallback((next: DesktopPaneKind) => {
    setPane((current) => current === next ? null : next);
  }, []);
  const closePane = useCallback(() => setPane(null), []);

  return (
    <DesktopPaneContext.Provider value={{ pane, togglePane, closePane }}>
      {children}
    </DesktopPaneContext.Provider>
  );
}
