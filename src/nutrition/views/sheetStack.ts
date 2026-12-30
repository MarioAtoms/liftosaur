const stack: (() => void)[] = [];

export function SheetStack_push(close: () => void): () => void {
  stack.push(close);
  return () => {
    const index = stack.indexOf(close);
    if (index >= 0) {
      stack.splice(index, 1);
    }
  };
}

export function SheetStack_closeTop(): boolean {
  const close = stack[stack.length - 1];
  close?.();
  return close != null;
}

if (typeof window !== "undefined") {
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && stack.length > 0) {
      event.stopPropagation();
      SheetStack_closeTop();
    }
  });
}
