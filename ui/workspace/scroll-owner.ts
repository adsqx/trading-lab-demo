/** Layout chooses document scrolling on desktop and a panel only on phones. */
export function workspaceScrollOwner(panel: HTMLElement, phone: boolean): HTMLElement | Window {
  return phone ? panel : window;
}

/** Visible part of the list: exclude sticky desktop chrome and the phone navigation. */
export function workspaceVisibleBounds(panel: HTMLElement, phone: boolean) {
  if (!phone) {
    const bar = panel.closest(".shell")?.querySelector(".topbar");
    return { top: Math.max(0, bar?.getBoundingClientRect().bottom ?? 0), bottom: window.innerHeight };
  }
  const frame = panel.getBoundingClientRect();
  const navigation = panel.closest(".shell")?.querySelector(".phone-nav")?.getBoundingClientRect();
  return { top: frame.top, bottom: navigation && navigation.height ? Math.min(frame.bottom, navigation.top) : frame.bottom };
}
