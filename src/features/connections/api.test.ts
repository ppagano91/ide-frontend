import { describe, expect, it } from "vitest";
import { parseConnectivity, parseDataSource, parseDataSourcePage } from "./api.ts";

const body = {
  id: 7,
  name: "catastro",
  host: "10.1.1.8",
  port: 5432,
  database_name: "geo",
  username: "lector",
  credential_reference: "local:source-7",
  is_active: false,
  created_at: "2026-12-10T12:00:00Z",
  updated_at: "2026-12-10T12:00:00Z",
  password: "stored-secret",
  access_token: "secret-access-token",
};

describe("data source responses", () => {
  it("keeps the reference and drops any secret field", () => {
    const source = parseDataSource(body);
    expect(source.credentialReference).toBe("local:source-7");
    expect(JSON.stringify(source)).not.toContain("stored-secret");
    expect(JSON.stringify(source)).not.toContain("secret-access-token");
    expect(source).not.toHaveProperty("password");
  });

  it("reads a page and a connectivity report", () => {
    const page = parseDataSourcePage({ items: [body], limit: 20, offset: 0, total: 1 });
    expect(page.items[0]?.name).toBe("catastro");
    expect(parseConnectivity({
      reachable: true,
      server_version: "PostgreSQL 16.1",
      postgis_available: true,
    })).toEqual({
      reachable: true,
      serverVersion: "PostgreSQL 16.1",
      postgisAvailable: true,
    });
  });
});
