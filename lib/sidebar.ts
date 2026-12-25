/** Remembers whether the desktop sidebar is kept open. The page reads it from `data-sidebar` on <html>. */
const KEY = "at_sidebar";

/** Runs before the first paint, or a sidebar that was kept open would push the page aside on every load. */
export const SIDEBAR_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="open")document.documentElement.dataset.sidebar="open"}catch{}`;

const listeners = new Set<() => void>();

export function subscribeToSidebar(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export const isSidebarKept = () => document.documentElement.dataset.sidebar === "open";

export function keepSidebar(open: boolean) {
  if (open) document.documentElement.dataset.sidebar = "open";
  else delete document.documentElement.dataset.sidebar;
  try {
    localStorage.setItem(KEY, open ? "open" : "closed");
  } catch {
    // Private windows may refuse storage; it still works until the page is reloaded
  }
  listeners.forEach((listener) => listener());
}
