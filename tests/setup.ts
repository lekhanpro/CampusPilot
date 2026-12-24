import "fake-indexeddb/auto";

const values = new Map<string, string>();
const localStorage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => void values.set(key, String(value)),
  removeItem: (key: string) => void values.delete(key),
  clear: () => values.clear()
};

Object.assign(globalThis, { window: globalThis });
Object.defineProperty(globalThis, "localStorage", { value: localStorage, configurable: true });
