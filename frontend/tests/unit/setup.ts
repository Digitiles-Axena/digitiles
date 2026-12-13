import '@testing-library/jest-dom/vitest';

// jsdom has no ResizeObserver; Radix (e.g. Checkbox) measures elements with it.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
