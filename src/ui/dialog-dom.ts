// SPDX-License-Identifier: Apache-2.0
export const dialogOwners = new WeakSet<HTMLDialogElement>();

export function keepDialogFocusVisible(dialog: HTMLDialogElement): void {
  const focused = dialog.ownerDocument.activeElement;
  if (focused instanceof HTMLElement && dialog.contains(focused)) {
    focused.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

export function returnDialogFocus(dialog: HTMLDialogElement): () => void {
  const document = dialog.ownerDocument;
  const opener = document.activeElement;
  const openerDialog = opener?.closest("dialog[open]");
  const next = opener?.nextElementSibling;
  const previous = opener?.previousElementSibling;
  return () => {
    if (!(opener instanceof HTMLElement) || !opener.isConnected) {
      for (const fallback of [next, previous, openerDialog]) {
        if (!(fallback instanceof HTMLElement) || !fallback.isConnected) continue;
        if (fallback instanceof HTMLDialogElement && !fallback.open) continue;
        fallback.focus({ preventScroll: true });
        if (document.activeElement === fallback) return;
      }
      return;
    }
    const focusedDialog = document.activeElement?.closest("dialog[open]");
    if (focusedDialog && !focusedDialog.contains(opener)) return;
    opener.focus({ preventScroll: true });
  };
}

export function trapDialogTab(dialog: HTMLDialogElement, event: KeyboardEvent): void {
  if (event.defaultPrevented || event.key !== "Tab" || !dialog.open ||
      !(event.target instanceof Element) || event.target.closest("dialog:modal") !== dialog) return;
  const tabbables = [...dialog.querySelectorAll<HTMLElement>(
    "a[href], area[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable]"
  )].filter(element => element.tabIndex >= 0 && !element.matches(":disabled") &&
    !element.closest("[hidden], [inert]") && element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === "visible");
  const tabOrder = (element: HTMLElement) => element.tabIndex || Number.MAX_SAFE_INTEGER;
  tabbables.sort((left, right) => tabOrder(left) - tabOrder(right));
  const first = tabbables[0];
  const last = tabbables.at(-1);
  if (!first || !last) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const focused = dialog.ownerDocument.activeElement;
  if (event.shiftKey ? focused === first : focused === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
