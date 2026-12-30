type IListener = () => void;

const stack: (() => void)[] = [];
const listeners = new Set<IListener>();

export function SheetStack_push(close: () => void): () => void {
  stack.push(close);
  listeners.forEach((listener) => listener());
  return () => {
    const index = stack.indexOf(close);
    if (index >= 0) {
      stack.splice(index, 1);
      listeners.forEach((listener) => listener());
    }
  };
}

export function SheetStack_count(): number {
  return stack.length;
}

export function SheetStack_listen(listener: IListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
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
