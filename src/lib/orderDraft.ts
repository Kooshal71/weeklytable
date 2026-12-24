// sessionStorage key for the order in progress on /order (see
// MenuBrowser). Cleared once an order is confirmed.
export const ORDER_DRAFT_KEY = "wt-order-draft-v1";

export function clearOrderDraft() {
  try {
    window.sessionStorage.removeItem(ORDER_DRAFT_KEY);
  } catch {
    // Storage blocked: nothing was saved either.
  }
}
