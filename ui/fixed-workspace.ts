import { onCleanup, onMount } from "solid-js";

export const fixedWorkspaceLayout = "wczesniejszy" as const;

/** Old bookmarks keep working; a stale layout preference no longer changes the workspace. */
export function fixedWorkspaceLink(path: string) {
  const url = new URL(path, "https://workspace.invalid");
  url.searchParams.delete("uklad");
  url.searchParams.delete("szerokosc");
  return url.pathname + url.search + url.hash;
}

export function headerCompactAt(top: number, compact: boolean) {
  return compact ? top > 3 : top >= 24;
}

/** Desktop's scroll container is the document; do not animate or move the rails. */
export function observeDocumentHeader(phone: () => boolean, compact: () => boolean, set: (compact: boolean) => void) {
  onMount(() => {
    const sync = () => {
      if (phone()) return;
      const next = headerCompactAt(window.scrollY, compact());
      if (next !== compact()) set(next);
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    onCleanup(() => window.removeEventListener("scroll", sync));
  });
}
