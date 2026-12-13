import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const sourceRoot = join(root, "src");

const forbidden = [
  "localStorage",
  "sessionStorage",
  "document.cookie",
  "Authorization",
  "Bearer",
  "access_token",
  "refresh_token",
  "id_token",
  "client_secret",
];

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry !== "test") {
        files.push(...sourceFiles(full));
      }
      continue;
    }
    if (/\.(ts|tsx|css)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

describe("browser secret handling", () => {
  it("does not read or store provider tokens in the application source", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(sourceRoot)) {
      const contents = readFileSync(file, "utf8");
      const visualPreferences = relative(sourceRoot, file).split("\\").join("/") === "preferences/storage.ts";
      for (const term of forbidden) {
        if (term === "localStorage" && visualPreferences) {
          continue;
        }
        if (contents.includes(term)) {
          offenders.push(`${file} contains ${term}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("keeps the frontend environment free of secrets and localhost", () => {
    for (const name of [".env.example", ".env.development"]) {
      const contents = readFileSync(join(root, name), "utf8");
      expect(contents).toContain("http://127.0.0.1:8000");
      expect(contents.toLowerCase()).not.toContain("localhost");
      expect(contents.toLowerCase()).not.toContain("secret");
      expect(contents.toLowerCase()).not.toContain("token");
      expect(contents.toLowerCase()).not.toContain("password");
    }
  });
});
