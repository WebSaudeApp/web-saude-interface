import { useEffect, useRef, type RefObject } from "react";

type DismissOptions = {
  // Also close on Escape anywhere on the page. Off by default because some
  // components already handle Escape on their own control.
  escape?: boolean;
};

/**
 * Closes a popup (menu, popover) when the visitor presses outside `ref`, and
 * optionally on Escape. Listens only while `open`.
 */
export function useDismiss(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
  onDismiss: () => void,
  { escape = false }: DismissOptions = {},
) {
  // The latest callback, so the listeners are not re-added on every render.
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    // pointerdown covers mouse, touch and pen, so tapping elsewhere on a phone
    // closes at once.
    function handlePointerDown(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) {
        dismissRef.current();
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        dismissRef.current();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    if (escape) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, ref, escape]);
}
