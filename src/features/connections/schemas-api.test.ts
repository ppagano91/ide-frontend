import { describe, expect, it } from "vitest";
import { parseAuthorizedSchemas, schemaNameProblem } from "./schemas-api.ts";

describe("authorized schema names", () => {
  it("accepts a lowercase identifier and rejects reserved names", () => {
    expect(schemaNameProblem("gis")).toBeNull();
    expect(schemaNameProblem("")).toBe("schemaNameRequired");
    expect(schemaNameProblem("GIS")).toBe("schemaNameInvalid");
    expect(schemaNameProblem("ide_catalog")).toBe("schemaReserved");
    expect(schemaNameProblem("pg_catalog")).toBe("schemaReserved");
    expect(schemaNameProblem("pg_temp")).toBe("schemaReserved");
    expect(schemaNameProblem("information_schema")).toBe("schemaReserved");
  });

  it("reads enabled and disabled rows without copying extra fields", () => {
    const rows = parseAuthorizedSchemas({
      items: [
        { schema_name: "gis", is_enabled: true, password: "stored-secret" },
        { schema_name: "app", is_enabled: false },
      ],
    });
    expect(rows).toEqual([
      { schemaName: "gis", isEnabled: true },
      { schemaName: "app", isEnabled: false },
    ]);
    expect(JSON.stringify(rows)).not.toContain("stored-secret");
  });
});
