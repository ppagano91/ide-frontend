import { describe, expect, it } from "vitest";
import type { DataSource } from "./api.ts";
import { connectionProblem, updatePayload, type ConnectionDraft } from "./fields.ts";

const draft: ConnectionDraft = {
  name: "catastro",
  host: "10.1.1.8",
  port: "5432",
  databaseName: "geo",
  username: "lector",
  password: "clave-nueva",
};

const source: DataSource = {
  id: 7,
  name: "catastro",
  host: "10.1.1.8",
  port: 5432,
  databaseName: "geo",
  username: "lector",
  credentialReference: "local:source-7",
  isActive: true,
  createdAt: "2026-12-10T12:00:00Z",
  updatedAt: "2026-12-10T12:00:00Z",
};

describe("connection fields", () => {
  it("accepts a literal address and rejects names, unspecified and multicast targets", () => {
    expect(connectionProblem(draft, "create")).toBeNull();
    expect(connectionProblem({ ...draft, host: "db.example.com" }, "create")).toBe("hostMustBeIp");
    expect(connectionProblem({ ...draft, host: "0.0.0.0" }, "create")).toBe("hostRejected");
    expect(connectionProblem({ ...draft, host: "224.0.0.1" }, "create")).toBe("hostRejected");
    expect(connectionProblem({ ...draft, host: "10.0.0.08" }, "create")).toBe("hostMustBeIp");
    expect(connectionProblem({ ...draft, host: "::" }, "create")).toBe("hostRejected");
    expect(connectionProblem({ ...draft, name: "con espacio" }, "create")).toBe("nameWhitespace");
    expect(connectionProblem({ ...draft, port: "0" }, "create")).toBe("portInvalid");
    expect(connectionProblem({ ...draft, password: "   " }, "create")).toBe("passwordRequired");
    expect(connectionProblem({ ...draft, password: "" }, "edit")).toBeNull();
  });

  it("sends only metadata that changed", () => {
    expect(updatePayload(source, draft)).toBeNull();
    expect(updatePayload(source, { ...draft, name: "catastro-2", password: "otra" })).toEqual({
      name: "catastro-2",
    });
    const changes = updatePayload(source, { ...draft, host: "10.2.2.2" });
    expect(changes).toEqual({ host: "10.2.2.2" });
    expect(changes).not.toHaveProperty("password");
  });
});
