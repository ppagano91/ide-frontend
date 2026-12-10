import { afterEach, describe, expect, it, vi } from "vitest";
import { apiBaseUrl } from "./config.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("apiBaseUrl", () => {
  it("returns the configured origin", () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8000");
    expect(apiBaseUrl()).toBe("http://127.0.0.1:8000");
  });

  it("rejects credentials in the URL", () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://user:secret-value@127.0.0.1:8000");
    expect(() => apiBaseUrl()).toThrow(/credentials/i);
  });

  it("rejects a path", () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:8000/api");
    expect(() => apiBaseUrl()).toThrow(/path/i);
  });

  it("rejects a non-http protocol", () => {
    vi.stubEnv("VITE_API_BASE_URL", "javascript:alert(1)");
    expect(() => apiBaseUrl()).toThrow(/http or https/i);
  });
});
