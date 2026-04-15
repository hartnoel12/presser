import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// next/font is a build-time transform; stub in tests.
vi.mock("next/font/google", () => ({
  Playfair_Display: () => ({ variable: "font-playfair", className: "playfair" }),
  DM_Sans: () => ({ variable: "font-dm-sans", className: "dm-sans" }),
}));

// next/navigation hooks default
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

// next/image → plain img tag
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { src, alt, ...rest } = props as any;
    // eslint-disable-next-line @next/next/no-img-element
    return Object.assign(document.createElement("img"), {
      src: String(src),
      alt: String(alt ?? ""),
      ...rest,
    });
  },
}));
