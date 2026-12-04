/**
 * The browser's classic scrollbar width (0 with overlay scrollbars, as on phones and macOS by default), stored on <html> as
 * `--scrollbar-width`. theme.css uses it for the scroll lock of modals and drawers: html keeps a stable scrollbar gutter, which
 * is dropped while the page is locked and replaced by a margin of exactly this width, so nothing moves.
 */
export function measureScrollbarWidth(doc: Document = document): number {
  const probe = doc.createElement("div");
  probe.style.cssText = "position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll;visibility:hidden";
  doc.body.appendChild(probe);
  const width = Math.max(0, probe.offsetWidth - probe.clientWidth);
  probe.remove();
  return width;
}

/** Measures once and sets `--scrollbar-width` (in px) on the root element. */
export function setScrollbarWidthVar(doc: Document = document): void {
  doc.documentElement.style.setProperty("--scrollbar-width", `${measureScrollbarWidth(doc)}px`);
}
