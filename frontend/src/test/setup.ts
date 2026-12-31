import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom has no layout, so give charts a size to draw in
class IdleResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = IdleResizeObserver;
Object.defineProperty(HTMLElement.prototype, "clientWidth", { value: 600 });
Object.defineProperty(HTMLElement.prototype, "clientHeight", { value: 300 });
Element.prototype.scrollTo = () => {};

afterEach(cleanup);
