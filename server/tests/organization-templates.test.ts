import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { sign } from "hono/jwt";
import { env } from "../src/config/env.ts";

const app = new Hono();
const testDir = mkdtempSync(join(tmpdir(), "minutes-org-templates-"));
let db: typeof import("../src/config/db.ts").db;
let resolveSection: typeof import("../src/services/organization-templates.ts").resolveOrganizationSection;
let headers: Record<string, string>;
let current: number;
let source: number;
let empty: number;
let localId: number;
let foreignId: number;
let structureId: number;
const foreignKey = "source-foreign";

function request(path: string, method = "GET", body?: object) {
  return app.request(path, { method, headers, body: JSON.stringify(body) });
}

beforeAll(async () => {
  const sqlitePath = env.sqlitePath;
  try {
    env.sqlitePath = join(testDir, "test.db");
    ({ db } = await import("../src/config/db.ts"));
  } finally {
    env.sqlitePath = sqlitePath;
  }
  const { runMigrations } = await import("../src/config/migrations.ts");
  await runMigrations();
  const service = await import("../src/services/organization-templates.ts");
  resolveSection = service.resolveOrganizationSection;
  app.route("/", (await import("../src/routes/organization-templates.ts")).default);
  app.route("/", (await import("../src/routes/meetings.ts")).default);
  app.route("/", (await import("../src/routes/sections.ts")).default);
  app.route("/", (await import("../src/routes/sources.ts")).default);

  const insertOrg = db.prepare("INSERT INTO organizations (slug, name) VALUES (?, ?)");
  current = Number(insertOrg.run("recipient", "Recipient").lastInsertRowid);
  source = Number(insertOrg.run("source", "Source Organization").lastInsertRowid);
  empty = Number(insertOrg.run("empty-catalog", "Empty Catalog").lastInsertRowid);
  const baseId = Number(db.run(
    "INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json) VALUES (?, ?, ?, ?, ?)",
    [current, "flexible", "Flexible", "unused.docx", JSON.stringify({ sections: [] })],
  ).lastInsertRowid);
  const userId = Number(db.run(
    "INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')",
    ["catalog-test@example.com", "unused"],
  ).lastInsertRowid);
  const token = await sign({ sub: userId, email: "catalog-test@example.com", role: "admin" }, env.jwtSecret);
  headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  localId = service.createOrganizationSection({
    organizationId: current, title: "Local", bodyText: "Local wording",
  }).section_template_id!;
  foreignId = service.createOrganizationSection({
    organizationId: source, title: "Foreign", bodyText: "Foreign wording",
  }).section_template_id!;
  service.upsertOrganizationOverride({
    organizationId: source,
    sectionTemplateId: foreignId,
    title: "Source title",
    bodyText: "Source wording <Financial Year>",
    requiredSources: ["accounts"],
    requiredVariables: ["financial-year"],
    userId,
  });
  db.run(
    "INSERT INTO section_template_definitions (key, title) VALUES ('catalog-test-shared', 'Shared')",
  );
  structureId = service.createMeetingStructure({
    organizationId: current, name: "Flexible", baseTemplateId: baseId,
  }).id;
});

afterAll(() => {
  db?.close();
  rmSync(testDir, { recursive: true, force: true });
});

test("source responses omit storage paths while retaining source metadata", async () => {
  const creation = await request("/meetings", "POST", { structure_id: structureId });
  expect(creation.status).toBe(201);
  const { meeting } = await creation.json();
  const path = `/meetings/${meeting.id}/sources`;
  expect(await (await request(path)).json()).toEqual({ sources: [] });
  expect((await request("/meetings/-1/sources")).status).toBe(404);

  const uploadDir = env.uploadDir;
  env.uploadDir = join(testDir, "uploads");
  try {
    const form = new FormData();
    form.set("section_key", "notes");
    form.set("text", "pasted notes");
    form.append("files", new File(["file notes"], "notes.txt", { type: "text/plain" }));
    const upload = await app.request(path, {
      method: "POST",
      headers: { Authorization: headers.Authorization! },
      body: form,
    });
    expect(upload.status).toBe(201);
    const { sources } = await upload.json();
    expect(sources).toHaveLength(2);
    expect(sources[0]).toMatchObject({ kind: "text", extracted_text: "pasted notes" });
    expect(sources[1]).toMatchObject({ original_name: "notes.txt", extracted_text: "file notes" });
    expect(db.query("SELECT stored_path FROM sources WHERE id = ?").get(sources[1].id)).toEqual({
      stored_path: expect.stringContaining(env.uploadDir),
    });
    for (const source of sources) expect(source).not.toHaveProperty("stored_path");
    for (const suffix of ["", "?section_key=notes"]) {
      const list = await (await request(path + suffix)).json();
      expect(list.sources).toEqual(
        sources.map((source: object) => ({ ...source, owner_email: "catalog-test@example.com" })),
      );
    }
  } finally {
    env.uploadDir = uploadDir;
  }
});

test("lists local and shared by default, with all and specific sources available", async () => {
  const path = `/organizations/${current}/section-templates`;
  const local = await (await request(path)).json();
  expect(local.sections).toEqual(expect.arrayContaining([
    expect.objectContaining({ section_template_id: localId, can_edit: true }),
    expect.objectContaining({ key: "catalog-test-shared", is_shared: true }),
  ]));
  expect(local.sections.some((section: { key: string }) => section.key === foreignKey)).toBe(false);

  const all = await (await request(`${path}?source=all`)).json();
  expect(all.sections).toEqual(expect.arrayContaining([
    expect.objectContaining({ section_template_id: localId }),
    expect.objectContaining({ key: "catalog-test-shared" }),
    expect.objectContaining({ section_template_id: foreignId, owner_organization_name: "Source Organization", can_edit: false }),
  ]));
  const specific = await (await request(`${path}?source=${source}`)).json();
  expect(specific.sections).toEqual([
    expect.objectContaining({ section_template_id: foreignId, owner_organization_id: source }),
  ]);
  expect(await (await request(`${path}?source=${empty}`)).json()).toEqual({ sections: [] });
  expect((await request(`${path}?source=-1`)).status).toBe(404);
});

test("resolves foreign wording without permitting edits or override deletion in the recipient", async () => {
  const expected = {
    key: foreignKey,
    title: "Source title",
    organization_id: current,
    owner_organization_id: source,
    owner_organization_name: "Source Organization",
    body_text: "Source wording <Financial Year>",
    required_sources: ["accounts"],
    required_variables: ["financial-year"],
    can_edit: false,
  };
  expect(resolveSection(current, foreignId)).toMatchObject(expected);
  expect(resolveSection(current, -1)).toBeNull();
  const path = `/organizations/${current}/section-templates/${foreignId}`;
  expect((await request(path, "PUT", { title: "Changed" })).status).toBe(404);
  expect((await request(`${path}/override`, "DELETE")).status).toBe(404);
  expect(resolveSection(current, foreignId)).toMatchObject(expected);
  expect(resolveSection(source, foreignId)).toMatchObject({ title: "Source title", can_edit: true });
});

test("saves foreign sections in order and initializes a meeting with foreign wording", async () => {
  const path = `/meeting-structures/${structureId}`;
  const saved = await request(path, "PATCH", { section_template_ids: [foreignId, localId] });
  expect(saved.status).toBe(200);
  const persisted = await (await request(path)).json();
  expect(persisted.structure.sections.map((section: { section_template_id: number }) => section.section_template_id))
    .toEqual([foreignId, localId]);
  expect((await request(path, "PATCH", { section_template_ids: [localId, -1] })).status).toBe(400);
  expect(await (await request(path)).json()).toEqual(persisted);

  const response = await request("/meetings", "POST", { structure_id: structureId });
  expect(response.status).toBe(201);
  const { meeting } = await response.json();
  const { sections } = await (await request(`/meetings/${meeting.id}/sections`)).json();
  expect(sections[0]).toMatchObject({
    section_key: foreignKey,
    title: "Source title",
    template_body_text: "Source wording <Financial Year>",
    required_sources: ["accounts"],
    required_variables: ["financial-year"],
  });
});

test("adds a foreign section to a flexible draft by template ID without changing its source", async () => {
  const update = await request(`/meeting-structures/${structureId}`, "PATCH", { section_template_ids: [] });
  expect(update.status).toBe(200);
  expect((await update.json()).structure.sections).toEqual([]);
  const { meeting } = await (await request("/meetings", "POST", { structure_id: structureId })).json();
  const path = `/meetings/${meeting.id}/sections`;
  expect((await request(path, "POST", { section_template_id: -1 })).status).toBe(404);
  const added = await request(path, "POST", { section_template_id: foreignId, title: "Ignored" });
  expect(added.status).toBe(201);
  expect((await added.json()).section).toMatchObject({
    section_key: foreignKey,
    title: "Source title",
    content_md: "Source wording <Financial Year>",
    required_sources: ["accounts"],
    required_variables: ["financial-year"],
  });
  expect((await request(path, "POST", { section_template_id: foreignId })).status).toBe(409);
  expect(resolveSection(source, foreignId)?.title).toBe("Source title");
});

test("provisions all Rangeeli Mahal formats and lets its flexible draft use SSD sections", async () => {
  const organization = db.query<{ id: number; name: string }, [string]>(
    "SELECT id, name FROM organizations WHERE slug = ?",
  );
  const rm = organization.get("rm")!;
  const ssd = organization.get("ssd")!;
  expect(rm.name).toBe("Jagadguru Kripalu Parishat - Rangeeli Mahal");
  const { structures } = await (await request(`/meeting-structures?organization_id=${rm.id}`)).json() as {
    structures: Array<{ id: number; name: string; slug: string }>;
  };
  const expected = [
    ["First Meeting", 17, true, false],
    ["Approval of Accounts Meeting", 9, false, false],
    ["Adoption of Accounts Meeting", 8, false, true],
    ["Flexible Meeting", 6, false, false],
  ] as const;
  expect(structures).toHaveLength(expected.length);
  for (const [name, count, isDefault, isAnnual] of expected) {
    const summary = structures.find((structure) => structure.name === name)!;
    const { structure } = await (await request(`/meeting-structures/${summary.id}`)).json();
    expect(structure).toMatchObject({ is_default: isDefault, is_annual: isAnnual });
    expect(structure.sections).toHaveLength(count);
  }

  const catalog = `/organizations/${rm.id}/section-templates`;
  const { sections: local } = await (await request(`${catalog}?source=${rm.id}`)).json();
  expect(local).toHaveLength(31);
  const { sections: foreign } = await (await request(`${catalog}?source=${ssd.id}`)).json();
  const section = foreign.find((item: { key: string }) => item.key === "ssd_garden-maintenance");
  expect(section).toMatchObject({ owner_organization_id: ssd.id, can_edit: false });

  const flexible = structures.find((structure) => structure.slug === "flexible-meeting")!;
  const creation = await request("/meetings", "POST", { structure_id: flexible.id });
  expect(creation.status).toBe(201);
  const { meeting } = await creation.json();
  const added = await request(`/meetings/${meeting.id}/sections`, "POST", {
    section_template_id: section.section_template_id,
  });
  expect(added.status).toBe(201);
  expect((await added.json()).section).toMatchObject({
    section_key: section.key,
    content_md: section.body_text,
  });
});
