import { db } from "./db.ts";
import { inferRequiredSources } from "../services/source-recommendations.ts";
import { inferRequiredVariables } from "../services/template-variables.ts";
import { parseTemplate, type ParsedTemplate } from "../services/template-parser.ts";
import {
  buildFlexibleMeetingTemplate,
  MEETING_TEMPLATE_TITLES,
} from "../services/meeting-template-catalog.ts";
import {
  buildRgsParsedTemplate,
  RGS_MEETING_TEMPLATES,
  RGS_SECTIONS,
} from "../services/rgs-template-catalog.ts";
import {
  buildSsdParsedTemplate,
  SSD_MEETING_TEMPLATES,
  SSD_ORGANIZATION,
  SSD_SECTIONS,
} from "../services/ssd-template-catalog.ts";
import {
  buildRmParsedTemplate,
  RM_MEETING_TEMPLATES,
  RM_ORGANIZATION,
  RM_SECTIONS,
} from "../services/rm-template-catalog.ts";
import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";

type Migration = { id: number; name: string } & (
  | { transactional: true; up: () => undefined }
  | { transactional?: false; up: () => void | Promise<void> }
);

const migrations: Migration[] = [
  {
    id: 1,
    name: "init",
    up: () => {
      db.exec(`
        CREATE TABLE users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'admin',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE organizations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE meeting_templates (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          slug TEXT NOT NULL,
          title TEXT NOT NULL,
          docx_path TEXT NOT NULL,
          parsed_json TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(organization_id, slug)
        );

        CREATE TABLE meetings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          template_id INTEGER NOT NULL REFERENCES meeting_templates(id) ON DELETE CASCADE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          label TEXT NOT NULL,
          meeting_date TEXT,
          previous_meeting_date TEXT,
          variables_json TEXT NOT NULL DEFAULT '{}',
          ai_provider TEXT,
          ai_model TEXT,
          status TEXT NOT NULL DEFAULT 'draft',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE sources (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          label TEXT,
          original_name TEXT,
          stored_path TEXT,
          mime TEXT,
          extracted_text TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE section_drafts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
          section_key TEXT NOT NULL,
          ordinal INTEGER NOT NULL,
          title TEXT NOT NULL,
          content_md TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          last_ai_provider TEXT,
          last_ai_model TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(meeting_id, section_key)
        );

        CREATE TABLE ai_runs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
          section_key TEXT,
          provider TEXT NOT NULL,
          model TEXT NOT NULL,
          prompt TEXT NOT NULL,
          response TEXT,
          error TEXT,
          duration_ms INTEGER,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX idx_meetings_user ON meetings(user_id);
        CREATE INDEX idx_sources_meeting ON sources(meeting_id);
        CREATE INDEX idx_sections_meeting ON section_drafts(meeting_id);
        CREATE INDEX idx_airuns_meeting ON ai_runs(meeting_id);
      `);
    },
  },
  {
    id: 2,
    name: "section_workflow_metadata",
    up: () => {
      db.exec(`
        ALTER TABLE section_drafts ADD COLUMN mode TEXT NOT NULL DEFAULT 'template';
        ALTER TABLE section_drafts ADD COLUMN required_sources_json TEXT NOT NULL DEFAULT '[]';
      `);

      const rows = db
        .query<
          {
            meeting_id: number;
            section_key: string;
            content_md: string;
            parsed_json: string;
          },
          []
        >(
          `SELECT s.meeting_id, s.section_key, s.content_md, t.parsed_json
         FROM section_drafts s
         JOIN meetings m ON m.id = s.meeting_id
         JOIN meeting_templates t ON t.id = m.template_id`,
        )
        .all();

      const update = db.prepare(
        `UPDATE section_drafts
         SET content_md = CASE WHEN content_md = '' THEN ? ELSE content_md END,
             required_sources_json = ?
         WHERE meeting_id = ? AND section_key = ?`,
      );

      const tx = db.transaction(() => {
        for (const row of rows) {
          const parsed = JSON.parse(row.parsed_json) as ParsedTemplate;
          const section = parsed.sections.find((s) => s.key === row.section_key);
          if (!section) continue;
          update.run(
            section.bodyText,
            JSON.stringify(inferRequiredSources(section.title, section.bodyText)),
            row.meeting_id,
            row.section_key,
          );
        }
      });
      tx();
    },
  },
  {
    id: 3,
    name: "refresh_section_source_recommendations",
    up: () => {
      const rows = db
        .query<
          {
            meeting_id: number;
            section_key: string;
            title: string;
            content_md: string;
            parsed_json: string;
          },
          []
        >(
          `SELECT s.meeting_id, s.section_key, s.title, s.content_md, t.parsed_json
         FROM section_drafts s
         JOIN meetings m ON m.id = s.meeting_id
         JOIN meeting_templates t ON t.id = m.template_id`,
        )
        .all();

      const update = db.prepare(
        `UPDATE section_drafts
         SET required_sources_json = ?
         WHERE meeting_id = ? AND section_key = ?`,
      );

      const tx = db.transaction(() => {
        for (const row of rows) {
          const parsed = JSON.parse(row.parsed_json) as ParsedTemplate;
          const section = parsed.sections.find((s) => s.key === row.section_key);
          const title = section?.title ?? row.title;
          const bodyText = section?.bodyText ?? row.content_md;
          update.run(
            JSON.stringify(inferRequiredSources(title, bodyText)),
            row.meeting_id,
            row.section_key,
          );
        }
      });
      tx();
    },
  },
  {
    id: 4,
    name: "refresh_template_sections_from_docx",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
            parsed_json: string;
          },
          []
        >("SELECT id, docx_path, parsed_json FROM meeting_templates")
        .all();

      for (const template of templates) {
        const oldParsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);

        const meetings = db
          .query<{ id: number }, [number]>("SELECT id FROM meetings WHERE template_id = ?")
          .all(template.id);

        const existingRows = db.query<
          {
            id: number;
            meeting_id: number;
            section_key: string;
            content_md: string;
            status: string;
            last_ai_provider: string | null;
          },
          [number]
        >(
          "SELECT id, meeting_id, section_key, content_md, status, last_ai_provider FROM section_drafts WHERE meeting_id = ? ORDER BY ordinal ASC",
        );

        const updateExisting = db.prepare(
          `UPDATE section_drafts
           SET ordinal = ?,
               title = ?,
               content_md = ?,
               required_sources_json = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        );
        const insertMissing = db.prepare(
          `INSERT INTO section_drafts
             (meeting_id, section_key, ordinal, title, content_md, status, mode, required_sources_json)
           VALUES (?, ?, ?, ?, ?, 'pending', 'template', ?)`,
        );

        const tx = db.transaction(() => {
          for (const meeting of meetings) {
            const rows = existingRows.all(meeting.id);
            const byKey = new Map(rows.map((row) => [row.section_key, row]));
            for (const section of parsed.sections) {
              const oldSection = oldParsed.sections.find((s) => s.key === section.key);
              const existing = byKey.get(section.key);
              const required = JSON.stringify(
                inferRequiredSources(section.title, section.bodyText),
              );
              if (existing) {
                const canReplaceContent =
                  !existing.content_md ||
                  existing.content_md === oldSection?.bodyText ||
                  (existing.status === "pending" && !existing.last_ai_provider);
                updateExisting.run(
                  section.ordinal,
                  section.title,
                  canReplaceContent ? section.bodyText : existing.content_md,
                  required,
                  existing.id,
                );
              } else {
                insertMissing.run(
                  meeting.id,
                  section.key,
                  section.ordinal,
                  section.title,
                  section.bodyText,
                  required,
                );
              }
            }
          }
        });
        tx();
      }
    },
  },
  {
    id: 5,
    name: "tighten_section_source_recommendations",
    up: () => {
      const rows = db
        .query<
          {
            meeting_id: number;
            section_key: string;
            title: string;
            content_md: string;
          },
          []
        >("SELECT meeting_id, section_key, title, content_md FROM section_drafts")
        .all();

      const update = db.prepare(
        `UPDATE section_drafts
         SET required_sources_json = ?
         WHERE meeting_id = ? AND section_key = ?`,
      );

      const tx = db.transaction(() => {
        for (const row of rows) {
          update.run(
            JSON.stringify(inferRequiredSources(row.title, row.content_md)),
            row.meeting_id,
            row.section_key,
          );
        }
      });
      tx();
    },
  },
  {
    id: 6,
    name: "merge_intro_and_refresh_variables",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
            parsed_json: string;
          },
          []
        >("SELECT id, docx_path, parsed_json FROM meeting_templates")
        .all();

      for (const template of templates) {
        const oldParsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);

        const meetings = db
          .query<{ id: number }, [number]>("SELECT id FROM meetings WHERE template_id = ?")
          .all(template.id);

        const selectSections = db.query<
          {
            id: number;
            section_key: string;
            content_md: string;
            status: string;
            mode: string;
            last_ai_provider: string | null;
          },
          [number]
        >(
          `SELECT id, section_key, content_md, status, mode, last_ai_provider
           FROM section_drafts
           WHERE meeting_id = ?
           ORDER BY ordinal ASC`,
        );
        const updateExisting = db.prepare(
          `UPDATE section_drafts
           SET ordinal = ?,
               title = ?,
               content_md = ?,
               required_sources_json = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        );
        const insertMissing = db.prepare(
          `INSERT INTO section_drafts
             (meeting_id, section_key, ordinal, title, content_md, status, mode, required_sources_json)
           VALUES (?, ?, ?, ?, ?, 'pending', 'template', ?)`,
        );
        const deleteObsoleteIntro = db.prepare(
          `DELETE FROM section_drafts
           WHERE meeting_id = ?
             AND section_key IN ('notice-of-the-meeting', 'signing-of-minutes', 'approval-of-proceedings')`,
        );

        const tx = db.transaction(() => {
          for (const meeting of meetings) {
            const rows = selectSections.all(meeting.id);
            const byKey = new Map(rows.map((row) => [row.section_key, row]));
            for (const section of parsed.sections) {
              const oldSection = oldParsed.sections.find((s) => s.key === section.key);
              const existing = byKey.get(section.key);
              const introRows =
                section.key === "introduction"
                  ? [
                      byKey.get("notice-of-the-meeting"),
                      byKey.get("signing-of-minutes"),
                      byKey.get("approval-of-proceedings"),
                    ].filter((row): row is NonNullable<typeof row> => row != null)
                  : [];
              const mergedIntroContent = introRows.some(
                (row) => row.status !== "pending" || row.last_ai_provider,
              )
                ? introRows
                    .map((row) => row.content_md)
                    .filter(Boolean)
                    .join("\n\n")
                : section.bodyText;
              const required = JSON.stringify(
                inferRequiredSources(section.title, section.bodyText),
              );
              if (existing) {
                const canReplaceContent =
                  !existing.content_md ||
                  existing.content_md === oldSection?.bodyText ||
                  (existing.status === "pending" && !existing.last_ai_provider);
                updateExisting.run(
                  section.ordinal,
                  section.title,
                  canReplaceContent ? mergedIntroContent : existing.content_md,
                  required,
                  existing.id,
                );
              } else {
                insertMissing.run(
                  meeting.id,
                  section.key,
                  section.ordinal,
                  section.title,
                  mergedIntroContent,
                  required,
                );
              }
            }
            deleteObsoleteIntro.run(meeting.id);
          }
        });
        tx();
      }
    },
  },
  {
    id: 7,
    name: "refresh_intro_variables_and_source_map",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
            parsed_json: string;
          },
          []
        >("SELECT id, docx_path, parsed_json FROM meeting_templates")
        .all();

      for (const template of templates) {
        const oldParsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);

        const meetings = db
          .query<{ id: number }, [number]>("SELECT id FROM meetings WHERE template_id = ?")
          .all(template.id);
        const selectSections = db.query<
          {
            id: number;
            section_key: string;
            content_md: string;
            status: string;
            last_ai_provider: string | null;
          },
          [number]
        >(
          `SELECT id, section_key, content_md, status, last_ai_provider
           FROM section_drafts
           WHERE meeting_id = ?
           ORDER BY ordinal ASC`,
        );
        const updateExisting = db.prepare(
          `UPDATE section_drafts
           SET ordinal = ?,
               title = ?,
               content_md = ?,
               required_sources_json = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        );
        const insertMissing = db.prepare(
          `INSERT INTO section_drafts
             (meeting_id, section_key, ordinal, title, content_md, status, mode, required_sources_json)
           VALUES (?, ?, ?, ?, ?, 'pending', 'template', ?)`,
        );

        const tx = db.transaction(() => {
          for (const meeting of meetings) {
            const rows = selectSections.all(meeting.id);
            const byKey = new Map(rows.map((row) => [row.section_key, row]));
            for (const section of parsed.sections) {
              const oldSection = oldParsed.sections.find((s) => s.key === section.key);
              const existing = byKey.get(section.key);
              const required = JSON.stringify(
                inferRequiredSources(section.title, section.bodyText),
              );
              if (existing) {
                const canReplaceContent =
                  !existing.content_md ||
                  existing.content_md === oldSection?.bodyText ||
                  (existing.status === "pending" && !existing.last_ai_provider);
                updateExisting.run(
                  section.ordinal,
                  section.title,
                  canReplaceContent ? section.bodyText : existing.content_md,
                  required,
                  existing.id,
                );
              } else {
                insertMissing.run(
                  meeting.id,
                  section.key,
                  section.ordinal,
                  section.title,
                  section.bodyText,
                  required,
                );
              }
            }
          }
        });
        tx();
      }
    },
  },
  {
    id: 8,
    name: "refresh_maintenance_source_recommendations",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
          },
          []
        >("SELECT id, docx_path FROM meeting_templates")
        .all();

      for (const template of templates) {
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);
      }

      const rows = db
        .query<
          {
            id: number;
            title: string;
            content_md: string;
          },
          []
        >("SELECT id, title, content_md FROM section_drafts")
        .all();
      const update = db.prepare(
        "UPDATE section_drafts SET required_sources_json = ?, updated_at = datetime('now') WHERE id = ?",
      );
      const tx = db.transaction(() => {
        for (const row of rows) {
          update.run(JSON.stringify(inferRequiredSources(row.title, row.content_md)), row.id);
        }
      });
      tx();
    },
  },
  {
    id: 9,
    name: "register_meeting_2_template",
    up: async () => {
      const org = db
        .query<{ id: number }, [string]>("SELECT id FROM organizations WHERE slug = ?")
        .get("jkp");
      if (!org) return;

      const templatePaths = [
        resolve(process.cwd(), "templates", "jkp", "meeting-1.docx"),
        resolve(process.cwd(), "templates", "jkp", "meeting-2.docx"),
      ];

      for (const docxPath of templatePaths) {
        if (!existsSync(docxPath)) continue;
        const slug = basename(docxPath, ".docx");
        const parsed = await parseTemplate(docxPath);
        const existing = db
          .query<{ id: number }, [number, string]>(
            "SELECT id FROM meeting_templates WHERE organization_id = ? AND slug = ?",
          )
          .get(org.id, slug);
        if (existing) {
          db.run(
            "UPDATE meeting_templates SET title = ?, docx_path = ?, parsed_json = ? WHERE id = ?",
            [parsed.title, docxPath, JSON.stringify(parsed), existing.id],
          );
        } else {
          db.run(
            `INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json)
             VALUES (?, ?, ?, ?, ?)`,
            [org.id, slug, parsed.title, docxPath, JSON.stringify(parsed)],
          );
        }
      }

      const rows = db
        .query<
          {
            id: number;
            title: string;
            content_md: string;
          },
          []
        >("SELECT id, title, content_md FROM section_drafts")
        .all();
      const update = db.prepare(
        "UPDATE section_drafts SET required_sources_json = ?, updated_at = datetime('now') WHERE id = ?",
      );
      const tx = db.transaction(() => {
        for (const row of rows) {
          update.run(JSON.stringify(inferRequiredSources(row.title, row.content_md)), row.id);
        }
      });
      tx();
    },
  },
  {
    id: 10,
    name: "section_template_body_text",
    up: () => {
      db.exec("ALTER TABLE section_drafts ADD COLUMN template_body_text TEXT NOT NULL DEFAULT '';");
      const rows = db
        .query<
          {
            id: number;
            section_key: string;
            content_md: string;
            parsed_json: string;
          },
          []
        >(
          `SELECT s.id, s.section_key, s.content_md, t.parsed_json
         FROM section_drafts s
         JOIN meetings m ON m.id = s.meeting_id
         JOIN meeting_templates t ON t.id = m.template_id`,
        )
        .all();
      const update = db.prepare("UPDATE section_drafts SET template_body_text = ? WHERE id = ?");
      const tx = db.transaction(() => {
        for (const row of rows) {
          const parsed = JSON.parse(row.parsed_json) as ParsedTemplate;
          const section = parsed.sections.find((s) => s.key === row.section_key);
          update.run(section?.bodyText ?? row.content_md, row.id);
        }
      });
      tx();
    },
  },
  {
    id: 11,
    name: "refresh_templates_v3",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
            parsed_json: string;
          },
          []
        >("SELECT id, docx_path, parsed_json FROM meeting_templates")
        .all();

      for (const template of templates) {
        if (!existsSync(template.docx_path)) continue;
        const oldParsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);

        const meetings = db
          .query<{ id: number }, [number]>("SELECT id FROM meetings WHERE template_id = ?")
          .all(template.id);

        const existingStmt = db.query<
          {
            id: number;
            meeting_id: number;
            section_key: string;
            content_md: string;
            template_body_text: string;
            status: string;
            last_ai_provider: string | null;
          },
          [number]
        >(
          "SELECT id, meeting_id, section_key, content_md, template_body_text, status, last_ai_provider FROM section_drafts WHERE meeting_id = ? ORDER BY ordinal ASC",
        );

        const updateExisting = db.prepare(
          `UPDATE section_drafts
           SET ordinal = ?,
               title = ?,
               content_md = ?,
               template_body_text = ?,
               required_sources_json = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        );
        const insertMissing = db.prepare(
          `INSERT INTO section_drafts
             (meeting_id, section_key, ordinal, title, content_md, template_body_text, status, mode, required_sources_json)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', 'template', ?)`,
        );

        const tx = db.transaction(() => {
          for (const meeting of meetings) {
            const rows = existingStmt.all(meeting.id);
            const byKey = new Map(rows.map((row) => [row.section_key, row]));
            for (const section of parsed.sections) {
              const existing = byKey.get(section.key);
              const oldSection = oldParsed.sections.find((s) => s.key === section.key);
              const required = JSON.stringify(
                inferRequiredSources(section.title, section.bodyText),
              );
              if (existing) {
                const canReplaceContent =
                  !existing.content_md ||
                  existing.content_md === oldSection?.bodyText ||
                  existing.content_md === existing.template_body_text ||
                  (existing.status === "pending" && !existing.last_ai_provider);
                updateExisting.run(
                  section.ordinal,
                  section.title,
                  canReplaceContent ? section.bodyText : existing.content_md,
                  section.bodyText,
                  required,
                  existing.id,
                );
              } else {
                insertMissing.run(
                  meeting.id,
                  section.key,
                  section.ordinal,
                  section.title,
                  section.bodyText,
                  section.bodyText,
                  required,
                );
              }
            }
          }
        });
        tx();
      }
    },
  },
  {
    id: 12,
    name: "register_meeting_3_template",
    up: async () => {
      const org = db
        .query<{ id: number }, [string]>("SELECT id FROM organizations WHERE slug = ?")
        .get("jkp");
      if (!org) return;

      const docxPath = resolve(process.cwd(), "templates", "jkp", "meeting-3.docx");
      if (!existsSync(docxPath)) return;
      const slug = basename(docxPath, ".docx");
      const parsed = await parseTemplate(docxPath);
      const existing = db
        .query<{ id: number }, [number, string]>(
          "SELECT id FROM meeting_templates WHERE organization_id = ? AND slug = ?",
        )
        .get(org.id, slug);
      if (existing) {
        db.run(
          "UPDATE meeting_templates SET title = ?, docx_path = ?, parsed_json = ? WHERE id = ?",
          [parsed.title, docxPath, JSON.stringify(parsed), existing.id],
        );
      } else {
        db.run(
          `INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json)
           VALUES (?, ?, ?, ?, ?)`,
          [org.id, slug, parsed.title, docxPath, JSON.stringify(parsed)],
        );
      }
    },
  },
  {
    id: 13,
    name: "refresh_templates_v4_and_sources",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
          },
          []
        >("SELECT id, docx_path FROM meeting_templates")
        .all();
      for (const template of templates) {
        if (!existsSync(template.docx_path)) continue;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);
      }

      const rows = db
        .query<
          {
            id: number;
            title: string;
            content_md: string;
          },
          []
        >("SELECT id, title, content_md FROM section_drafts")
        .all();
      const update = db.prepare(
        "UPDATE section_drafts SET required_sources_json = ?, updated_at = datetime('now') WHERE id = ?",
      );
      const tx = db.transaction(() => {
        for (const row of rows) {
          update.run(JSON.stringify(inferRequiredSources(row.title, row.content_md)), row.id);
        }
      });
      tx();
    },
  },
  {
    id: 14,
    name: "refresh_templates_v5_rosa_boilerplate",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
            parsed_json: string;
          },
          []
        >("SELECT id, docx_path, parsed_json FROM meeting_templates")
        .all();

      for (const template of templates) {
        if (!existsSync(template.docx_path)) continue;
        const oldParsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);

        const meetings = db
          .query<{ id: number }, [number]>("SELECT id FROM meetings WHERE template_id = ?")
          .all(template.id);

        const existingStmt = db.query<
          {
            id: number;
            meeting_id: number;
            section_key: string;
            content_md: string;
            template_body_text: string;
            status: string;
            last_ai_provider: string | null;
          },
          [number]
        >(
          "SELECT id, meeting_id, section_key, content_md, template_body_text, status, last_ai_provider FROM section_drafts WHERE meeting_id = ? ORDER BY ordinal ASC",
        );

        const updateExisting = db.prepare(
          `UPDATE section_drafts
           SET title = ?,
               content_md = ?,
               template_body_text = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        );

        const tx = db.transaction(() => {
          for (const meeting of meetings) {
            const rows = existingStmt.all(meeting.id);
            const byKey = new Map(rows.map((row) => [row.section_key, row]));
            for (const section of parsed.sections) {
              const existing = byKey.get(section.key);
              if (!existing) continue;
              const oldSection = oldParsed.sections.find((s) => s.key === section.key);
              const canReplaceContent =
                !existing.content_md ||
                existing.content_md === oldSection?.bodyText ||
                existing.content_md === existing.template_body_text ||
                (existing.status === "pending" && !existing.last_ai_provider);
              updateExisting.run(
                section.title,
                canReplaceContent ? section.bodyText : existing.content_md,
                section.bodyText,
                existing.id,
              );
            }
          }
        });
        tx();
      }
    },
  },
  {
    id: 15,
    name: "custom_section_templates",
    up: () => {
      db.exec(`
        CREATE TABLE custom_section_templates (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          key TEXT NOT NULL,
          title TEXT NOT NULL,
          body_text TEXT NOT NULL DEFAULT '',
          required_sources_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX idx_custom_section_templates_user ON custom_section_templates(user_id);
      `);
    },
  },
  {
    id: 16,
    name: "refresh_templates_v6_required_vars",
    up: async () => {
      // Re-parse templates so parsed_json reflects the current parser (clean,
      // de-duplicated global placeholders + always-present required variables).
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
          },
          []
        >("SELECT id, docx_path FROM meeting_templates")
        .all();
      for (const template of templates) {
        if (!existsSync(template.docx_path)) continue;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);
      }
    },
  },
  {
    id: 17,
    name: "template_variable_values",
    up: () => {
      db.exec(`
        CREATE TABLE template_variable_values (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token TEXT NOT NULL,
          value TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(user_id, token, value)
        );
        CREATE INDEX idx_template_variable_values_user_token
          ON template_variable_values(user_id, token);
      `);
    },
  },
  {
    id: 18,
    name: "section_required_variables",
    up: () => {
      db.exec(
        "ALTER TABLE section_drafts ADD COLUMN required_variables_json TEXT NOT NULL DEFAULT '[]';",
      );
      db.exec(
        "ALTER TABLE custom_section_templates ADD COLUMN required_variables_json TEXT NOT NULL DEFAULT '[]';",
      );

      const drafts = db
        .query<{ id: number; title: string; template_body_text: string }, []>(
          "SELECT id, title, template_body_text FROM section_drafts",
        )
        .all();
      const updateDraft = db.prepare(
        "UPDATE section_drafts SET required_variables_json = ? WHERE id = ?",
      );
      const customs = db
        .query<{ id: number; title: string; body_text: string }, []>(
          "SELECT id, title, body_text FROM custom_section_templates",
        )
        .all();
      const updateCustom = db.prepare(
        "UPDATE custom_section_templates SET required_variables_json = ? WHERE id = ?",
      );
      const tx = db.transaction(() => {
        for (const d of drafts) {
          updateDraft.run(
            JSON.stringify(inferRequiredVariables(d.template_body_text ?? "", d.title)),
            d.id,
          );
        }
        for (const cust of customs) {
          updateCustom.run(
            JSON.stringify(inferRequiredVariables(cust.body_text ?? "", cust.title)),
            cust.id,
          );
        }
      });
      tx();
    },
  },
  {
    id: 19,
    name: "user_template_variables",
    up: () => {
      db.exec(`
        CREATE TABLE user_template_variables (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token TEXT NOT NULL,
          raw TEXT NOT NULL,
          kind TEXT NOT NULL DEFAULT 'text',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(user_id, token)
        );
        CREATE INDEX idx_user_template_variables_user
          ON user_template_variables(user_id);

        CREATE TABLE user_template_variable_mappings (
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token TEXT NOT NULL,
          section_key TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY(user_id, token, section_key)
        );
        CREATE INDEX idx_user_template_variable_mappings_user_section
          ON user_template_variable_mappings(user_id, section_key);
      `);
    },
  },
  {
    id: 20,
    name: "template_variable_mapping_exclusions",
    up: () => {
      db.exec(`
        CREATE TABLE user_template_variable_mapping_exclusions (
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token TEXT NOT NULL,
          section_key TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY(user_id, token, section_key)
        );
        CREATE INDEX idx_user_template_variable_mapping_exclusions_user_section
          ON user_template_variable_mapping_exclusions(user_id, section_key);
      `);
    },
  },
  {
    id: 21,
    name: "section_prompt_overrides",
    up: () => {
      db.exec(`
        CREATE TABLE section_prompt_overrides (
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
          section_key TEXT NOT NULL,
          prompt TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY(user_id, meeting_id, section_key)
        );
        CREATE INDEX idx_section_prompt_overrides_meeting
          ON section_prompt_overrides(user_id, meeting_id);
      `);
    },
  },
  {
    id: 22,
    name: "source_section_keys",
    up: () => {
      db.exec("ALTER TABLE sources ADD COLUMN section_key TEXT;");
      db.run(
        "UPDATE sources SET section_key = substr(label, 11) WHERE section_key IS NULL AND label LIKE '__section:%'",
      );
      const sources = db
        .query<{ id: number; meeting_id: number; label: string | null }, []>(
          "SELECT id, meeting_id, label FROM sources WHERE section_key IS NULL AND label IS NOT NULL AND label NOT LIKE '__section:%'",
        )
        .all();
      const sections = db.query<{ section_key: string; required_sources_json: string }, [number]>(
        "SELECT section_key, required_sources_json FROM section_drafts WHERE meeting_id = ?",
      );
      const update = db.prepare("UPDATE sources SET section_key = ? WHERE id = ?");
      const tx = db.transaction(() => {
        for (const source of sources) {
          const matches = sections.all(source.meeting_id).filter((section) => {
            try {
              const labels = JSON.parse(section.required_sources_json) as unknown;
              return Array.isArray(labels) && labels.includes(source.label);
            } catch {
              return false;
            }
          });
          if (matches.length === 1) update.run(matches[0]!.section_key, source.id);
        }
      });
      tx();
    },
  },
  {
    id: 23,
    name: "refresh_templates_pronoun_variables",
    up: async () => {
      const templates = db
        .query<
          {
            id: number;
            docx_path: string;
            parsed_json: string;
          },
          []
        >("SELECT id, docx_path, parsed_json FROM meeting_templates")
        .all();
      const existingStmt = db.query<
        {
          id: number;
          meeting_id: number;
          section_key: string;
          content_md: string;
          template_body_text: string;
          status: string;
          last_ai_provider: string | null;
        },
        [number]
      >(
        "SELECT id, meeting_id, section_key, content_md, template_body_text, status, last_ai_provider FROM section_drafts WHERE meeting_id = ? ORDER BY ordinal ASC",
      );
      const updateExisting = db.prepare(
        `UPDATE section_drafts
         SET title = ?,
             content_md = ?,
             template_body_text = ?,
             required_variables_json = ?,
             updated_at = datetime('now')
         WHERE id = ?`,
      );
      for (const template of templates) {
        if (!existsSync(template.docx_path)) continue;
        const oldParsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        const parsed = await parseTemplate(template.docx_path);
        db.run("UPDATE meeting_templates SET title = ?, parsed_json = ? WHERE id = ?", [
          parsed.title,
          JSON.stringify(parsed),
          template.id,
        ]);
        const meetings = db
          .query<{ id: number }, [number]>("SELECT id FROM meetings WHERE template_id = ?")
          .all(template.id);
        const tx = db.transaction(() => {
          for (const meeting of meetings) {
            const rows = existingStmt.all(meeting.id);
            const byKey = new Map(rows.map((row) => [row.section_key, row]));
            for (const section of parsed.sections) {
              const existing = byKey.get(section.key);
              if (!existing) continue;
              const oldSection = oldParsed.sections.find((s) => s.key === section.key);
              const canReplaceContent =
                !existing.content_md ||
                existing.content_md === oldSection?.bodyText ||
                existing.content_md === existing.template_body_text ||
                (existing.status === "pending" && !existing.last_ai_provider);
              updateExisting.run(
                section.title,
                canReplaceContent ? section.bodyText : existing.content_md,
                section.bodyText,
                JSON.stringify(inferRequiredVariables(section.bodyText, section.title)),
                existing.id,
              );
            }
          }
        });
        tx();
      }
    },
  },
  {
    id: 24,
    name: "user_email_2fa_super_admin",
    up: () => {
      db.exec(`
        ALTER TABLE users ADD COLUMN two_factor_secret TEXT;
        ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN updated_at TEXT;
      `);
      db.run("UPDATE users SET updated_at = COALESCE(updated_at, created_at, datetime('now'))");
      const linkUser = (candidates: string[], email: string, role: string) => {
        const target = db
          .query<{ id: number }, [string]>("SELECT id FROM users WHERE lower(email) = ?")
          .get(email);
        const source =
          target ??
          db
            .query<{ id: number }, string[]>(
              `SELECT id FROM users WHERE lower(email) IN (${candidates.map(() => "?").join(",")}) ORDER BY id LIMIT 1`,
            )
            .get(...candidates);
        if (!source) return;
        db.run("UPDATE users SET email = ?, role = ?, updated_at = datetime('now') WHERE id = ?", [
          email,
          role,
          source.id,
        ]);
      };
      linkUser(["admin", "udgam", "udgam@jkp.org.in"], "udgam@jkp.org.in", "super_admin");
      linkUser(["dalpana", "dalpana@jkp.org.in"], "dalpana@jkp.org.in", "admin");
    },
  },
  {
    id: 25,
    name: "google_oauth_user_binding",
    up: () => {
      db.exec("ALTER TABLE users ADD COLUMN google_sub TEXT;");
      db.exec(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;",
      );
    },
  },
  {
    id: 26,
    name: "template_variable_value_gender",
    up: () => {
      db.exec("ALTER TABLE template_variable_values ADD COLUMN gender TEXT;");
    },
  },
  {
    id: 27,
    name: "user_section_prompt_templates",
    up: () => {
      db.exec(`
        CREATE TABLE user_section_prompt_templates (
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          section_key TEXT NOT NULL,
          prompt TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY(user_id, section_key)
        );
      `);
      const strip = (prompt: string) =>
        prompt
          .replace(
            /\n*Current source material for this run \(authoritative\):[\s\S]*?(?:\n\nUse the current source material above when updating the section\.?|$)/g,
            "",
          )
          .replace(
            /\n*Sources:\n--- source [\s\S]*?(?=\nPlaceholders to fill \(leave as-is if no data\):|\n\nReplace each <placeholder>|\n\nReturn the rewritten section body only|$)/g,
            "\n",
          )
          .replace(/\n*Sources: \(none provided\)\n*/g, "\n")
          .trim();
      const rows = db
        .query<{ user_id: number; section_key: string; prompt: string }, []>(
          "SELECT user_id, section_key, prompt FROM section_prompt_overrides ORDER BY updated_at ASC, created_at ASC",
        )
        .all();
      const upsert = db.prepare(
        `INSERT INTO user_section_prompt_templates (user_id, section_key, prompt, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, section_key)
         DO UPDATE SET prompt = excluded.prompt, updated_at = datetime('now')`,
      );
      const tx = db.transaction(() => {
        for (const row of rows) {
          const prompt = strip(row.prompt);
          if (prompt) upsert.run(row.user_id, row.section_key, prompt);
        }
      });
      tx();
    },
  },
  {
    id: 28,
    name: "meeting_is_annual",
    up: () => {
      db.exec("ALTER TABLE meetings ADD COLUMN is_annual INTEGER NOT NULL DEFAULT 0;");
    },
  },
  {
    id: 29,
    name: "meeting_template_titles_and_flexible_meeting",
    up: () => {
      const org = db
        .query<{ id: number }, [string]>("SELECT id FROM organizations WHERE slug = ?")
        .get("jkp");
      if (!org) return;
      for (const [slug, title] of Object.entries(MEETING_TEMPLATE_TITLES)) {
        db.run("UPDATE meeting_templates SET title = ? WHERE organization_id = ? AND slug = ?", [
          title,
          org.id,
          slug,
        ]);
      }
      const base = db
        .query<{ docx_path: string; parsed_json: string }, [number, string]>(
          "SELECT docx_path, parsed_json FROM meeting_templates WHERE organization_id = ? AND slug = ?",
        )
        .get(org.id, "meeting-1");
      if (!base) return;
      const parsed = buildFlexibleMeetingTemplate(JSON.parse(base.parsed_json) as ParsedTemplate);
      const existing = db
        .query<{ id: number }, [number, string]>(
          "SELECT id FROM meeting_templates WHERE organization_id = ? AND slug = ?",
        )
        .get(org.id, "flexible-meeting");
      if (existing) {
        db.run(
          "UPDATE meeting_templates SET title = ?, docx_path = ?, parsed_json = ? WHERE id = ?",
          [parsed.title, base.docx_path, JSON.stringify(parsed), existing.id],
        );
      } else {
        db.run(
          `INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json)
           VALUES (?, ?, ?, ?, ?)`,
          [org.id, "flexible-meeting", parsed.title, base.docx_path, JSON.stringify(parsed)],
        );
      }
    },
  },
  {
    id: 30,
    name: "organization_template_model",
    up: () => {
      db.exec(`
        CREATE TABLE section_template_definitions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          key TEXT NOT NULL UNIQUE,
          owner_organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          body_text TEXT NOT NULL DEFAULT '',
          required_sources_json TEXT NOT NULL DEFAULT '[]',
          required_variables_json TEXT NOT NULL DEFAULT '[]',
          origin_template_id INTEGER REFERENCES meeting_templates(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX idx_section_template_definitions_owner
          ON section_template_definitions(owner_organization_id);

        CREATE TABLE organization_section_overrides (
          organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          section_template_id INTEGER NOT NULL REFERENCES section_template_definitions(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          body_text TEXT NOT NULL DEFAULT '',
          required_sources_json TEXT NOT NULL DEFAULT '[]',
          required_variables_json TEXT NOT NULL DEFAULT '[]',
          updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (organization_id, section_template_id)
        );

        CREATE TABLE meeting_structures (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
          base_template_id INTEGER NOT NULL REFERENCES meeting_templates(id) ON DELETE RESTRICT,
          slug TEXT NOT NULL,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          is_default INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE (organization_id, slug)
        );
        CREATE INDEX idx_meeting_structures_organization
          ON meeting_structures(organization_id, is_active, name);

        CREATE TABLE meeting_structure_sections (
          meeting_structure_id INTEGER NOT NULL REFERENCES meeting_structures(id) ON DELETE CASCADE,
          section_template_id INTEGER NOT NULL REFERENCES section_template_definitions(id) ON DELETE RESTRICT,
          ordinal INTEGER NOT NULL,
          PRIMARY KEY (meeting_structure_id, section_template_id),
          UNIQUE (meeting_structure_id, ordinal)
        );

        ALTER TABLE meetings ADD COLUMN organization_id INTEGER REFERENCES organizations(id) ON DELETE RESTRICT;
        ALTER TABLE meetings ADD COLUMN meeting_structure_id INTEGER REFERENCES meeting_structures(id) ON DELETE SET NULL;
      `);

      const templates = db
        .query<
          {
            id: number;
            organization_id: number;
            slug: string;
            title: string;
            parsed_json: string;
          },
          []
        >("SELECT id, organization_id, slug, title, parsed_json FROM meeting_templates ORDER BY id")
        .all();
      const insertDefinition = db.prepare(
        `INSERT OR IGNORE INTO section_template_definitions
           (key, owner_organization_id, title, body_text, required_sources_json, required_variables_json, origin_template_id)
         VALUES (?, NULL, ?, ?, ?, ?, ?)`,
      );
      for (const template of templates) {
        const parsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        for (const section of parsed.sections) {
          insertDefinition.run(
            section.key,
            section.title,
            section.bodyText,
            JSON.stringify(inferRequiredSources(section.title, section.bodyText)),
            JSON.stringify(inferRequiredVariables(section.bodyText, section.title)),
            template.id,
          );
        }
      }

      const insertStructure = db.prepare(
        `INSERT INTO meeting_structures
           (organization_id, base_template_id, slug, name, is_default)
         VALUES (?, ?, ?, ?, ?)`,
      );
      const insertStructureSection = db.prepare(
        `INSERT INTO meeting_structure_sections
           (meeting_structure_id, section_template_id, ordinal)
         VALUES (?, ?, ?)`,
      );
      const seenOrganizations = new Set<number>();
      for (const template of templates) {
        const structure = insertStructure.run(
          template.organization_id,
          template.id,
          template.slug,
          template.title,
          seenOrganizations.has(template.organization_id) ? 0 : 1,
        );
        seenOrganizations.add(template.organization_id);
        const structureId = Number(structure.lastInsertRowid);
        const parsed = JSON.parse(template.parsed_json) as ParsedTemplate;
        for (const [index, section] of parsed.sections.entries()) {
          const definition = db
            .query<{ id: number }, [string]>(
              "SELECT id FROM section_template_definitions WHERE key = ?",
            )
            .get(section.key);
          if (definition) insertStructureSection.run(structureId, definition.id, index + 1);
        }
      }
    },
  },
  {
    id: 31,
    name: "radha_govind_samiti_templates",
    up: () => {
      db.exec("ALTER TABLE meeting_structures ADD COLUMN meeting_body TEXT NOT NULL DEFAULT ''; ");
      db.exec("ALTER TABLE meeting_structures ADD COLUMN is_annual INTEGER NOT NULL DEFAULT 0;");
      db.run(
        `INSERT INTO organizations (slug, name) VALUES ('rgs', 'Radha Govind Samiti')
         ON CONFLICT(slug) DO UPDATE SET name = excluded.name`,
      );
      const organization = db
        .query<{ id: number }, [string]>("SELECT id FROM organizations WHERE slug = ?")
        .get("rgs");
      if (!organization) throw new Error("Unable to register Radha Govind Samiti");

      const templateIds = new Map<string, number>();
      for (const template of RGS_MEETING_TEMPLATES) {
        const docxPath = resolve(process.cwd(), "templates", "rgs", template.document);
        if (!existsSync(docxPath)) throw new Error(`RGS document layout missing: ${docxPath}`);
        const parsed = buildRgsParsedTemplate(template);
        db.run(
          `INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(organization_id, slug) DO UPDATE SET
             title = excluded.title,
             docx_path = excluded.docx_path,
             parsed_json = excluded.parsed_json`,
          [organization.id, template.slug, template.title, docxPath, JSON.stringify(parsed)],
        );
        const row = db
          .query<{ id: number }, [number, string]>(
            "SELECT id FROM meeting_templates WHERE organization_id = ? AND slug = ?",
          )
          .get(organization.id, template.slug);
        if (!row) throw new Error(`Unable to register RGS meeting template: ${template.slug}`);
        templateIds.set(template.slug, row.id);
      }

      const sectionIds = new Map<string, number>();
      for (const section of RGS_SECTIONS) {
        const originTemplate = RGS_MEETING_TEMPLATES.find((template) =>
          template.sectionKeys.includes(section.key),
        );
        db.run(
          `INSERT INTO section_template_definitions
             (key, owner_organization_id, title, body_text, required_sources_json, required_variables_json, origin_template_id)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET
             owner_organization_id = excluded.owner_organization_id,
             title = excluded.title,
             body_text = excluded.body_text,
             required_sources_json = excluded.required_sources_json,
             required_variables_json = excluded.required_variables_json,
             origin_template_id = excluded.origin_template_id,
             updated_at = datetime('now')`,
          [
            section.key,
            organization.id,
            section.title,
            section.bodyText,
            JSON.stringify(
              section.requiredSources ?? inferRequiredSources(section.title, section.bodyText),
            ),
            JSON.stringify(inferRequiredVariables(section.bodyText, section.title)),
            originTemplate ? (templateIds.get(originTemplate.slug) ?? null) : null,
          ],
        );
        const row = db
          .query<{ id: number }, [string]>(
            "SELECT id FROM section_template_definitions WHERE key = ?",
          )
          .get(section.key);
        if (!row) throw new Error(`Unable to register RGS section template: ${section.key}`);
        sectionIds.set(section.key, row.id);
      }

      for (const template of RGS_MEETING_TEMPLATES) {
        const baseTemplateId = templateIds.get(template.slug);
        if (!baseTemplateId) continue;
        db.run(
          `INSERT INTO meeting_structures
             (organization_id, base_template_id, slug, name, description, is_default, is_active, meeting_body, is_annual)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
           ON CONFLICT(organization_id, slug) DO UPDATE SET
             base_template_id = excluded.base_template_id,
             name = excluded.name,
             description = excluded.description,
             is_default = excluded.is_default,
             is_active = 1,
             meeting_body = excluded.meeting_body,
             is_annual = excluded.is_annual,
             updated_at = datetime('now')`,
          [
            organization.id,
            baseTemplateId,
            template.slug,
            template.title,
            template.description,
            template.slug === "first-meeting" ? 1 : 0,
            template.meetingBody,
            template.isAnnual ? 1 : 0,
          ],
        );
        const structure = db
          .query<{ id: number }, [number, string]>(
            "SELECT id FROM meeting_structures WHERE organization_id = ? AND slug = ?",
          )
          .get(organization.id, template.slug);
        if (!structure)
          throw new Error(`Unable to register RGS meeting structure: ${template.slug}`);
        const replaceSections = db.transaction(() => {
          db.run("DELETE FROM meeting_structure_sections WHERE meeting_structure_id = ?", [
            structure.id,
          ]);
          const insertSection = db.prepare(
            "INSERT INTO meeting_structure_sections (meeting_structure_id, section_template_id, ordinal) VALUES (?, ?, ?)",
          );
          template.sectionKeys.forEach((key, index) => {
            const sectionId = sectionIds.get(key);
            if (!sectionId) throw new Error(`RGS meeting structure section missing: ${key}`);
            insertSection.run(structure.id, sectionId, index + 1);
          });
        });
        replaceSections();
      }
    },
  },
  {
    id: 32,
    name: "rgs_general_body_flexible_meeting_and_meeting_type",
    up: () => {
      db.exec("ALTER TABLE meetings ADD COLUMN meeting_type TEXT NOT NULL DEFAULT '';");
      db.run(
        `UPDATE meetings SET organization_id = (
           SELECT organization_id FROM meeting_templates WHERE id = meetings.template_id
         ) WHERE organization_id IS NULL`,
      );
      db.run(
        `UPDATE meetings SET meeting_type = 'annual'
         WHERE is_annual = 1
           AND organization_id = (SELECT id FROM organizations WHERE slug = 'rgs')`,
      );
      const organization = db
        .query<{ id: number }, [string]>("SELECT id FROM organizations WHERE slug = ?")
        .get("rgs");
      const template = RGS_MEETING_TEMPLATES.find(
        (candidate) => candidate.slug === "general-body-flexible-meeting",
      );
      if (!organization || !template) return;
      const docxPath = resolve(process.cwd(), "templates", "rgs", template.document);
      if (!existsSync(docxPath)) throw new Error(`RGS document layout missing: ${docxPath}`);
      const parsed = buildRgsParsedTemplate(template);
      db.run(
        `INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(organization_id, slug) DO UPDATE SET
           title = excluded.title,
           docx_path = excluded.docx_path,
           parsed_json = excluded.parsed_json`,
        [organization.id, template.slug, template.title, docxPath, JSON.stringify(parsed)],
      );
      const baseTemplate = db
        .query<{ id: number }, [number, string]>(
          "SELECT id FROM meeting_templates WHERE organization_id = ? AND slug = ?",
        )
        .get(organization.id, template.slug);
      if (!baseTemplate) throw new Error("Unable to register RGS General Body flexible meeting");
      db.run(
        `INSERT INTO meeting_structures
           (organization_id, base_template_id, slug, name, description, is_default, is_active, meeting_body, is_annual)
         VALUES (?, ?, ?, ?, ?, 0, 1, ?, 0)
         ON CONFLICT(organization_id, slug) DO UPDATE SET
           base_template_id = excluded.base_template_id,
           name = excluded.name,
           description = excluded.description,
           is_active = 1,
           meeting_body = excluded.meeting_body,
           is_annual = 0,
           updated_at = datetime('now')`,
        [
          organization.id,
          baseTemplate.id,
          template.slug,
          template.title,
          template.description,
          template.meetingBody,
        ],
      );
      const structure = db
        .query<{ id: number }, [number, string]>(
          "SELECT id FROM meeting_structures WHERE organization_id = ? AND slug = ?",
        )
        .get(organization.id, template.slug);
      if (!structure) throw new Error("Unable to register RGS General Body flexible structure");
      const insertSection = db.prepare(
        "INSERT INTO meeting_structure_sections (meeting_structure_id, section_template_id, ordinal) VALUES (?, ?, ?)",
      );
      const replaceSections = db.transaction(() => {
        db.run("DELETE FROM meeting_structure_sections WHERE meeting_structure_id = ?", [
          structure.id,
        ]);
        template.sectionKeys.forEach((key, index) => {
          const section = db
            .query<{ id: number }, [string]>(
              "SELECT id FROM section_template_definitions WHERE key = ?",
            )
            .get(key);
          if (!section) throw new Error(`RGS meeting structure section missing: ${key}`);
          insertSection.run(structure.id, section.id, index + 1);
        });
      });
      replaceSections();
    },
  },
  {
    id: 33,
    name: "shyama_shyam_dham_templates",
    transactional: true,
    up: () => {
      const insertOrganization = db.query<{ id: number }, [string, string]>(
        "INSERT INTO organizations (slug, name) VALUES (?, ?) RETURNING id",
      );
      const organization = insertOrganization.get(SSD_ORGANIZATION.slug, SSD_ORGANIZATION.name);
      if (!organization) throw new Error("Unable to register SSD organization");

      const insertTemplate = db.query<{ id: number }, [number, string, string, string, string]>(
        `INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json)
         VALUES (?, ?, ?, ?, ?) RETURNING id`,
      );
      const templateIds = new Map<string, number>();
      for (const template of SSD_MEETING_TEMPLATES) {
        const docxPath = resolve(process.cwd(), "templates", SSD_ORGANIZATION.slug, template.document);
        if (!existsSync(docxPath)) throw new Error(`SSD document layout missing: ${docxPath}`);
        const row = insertTemplate.get(
          organization.id,
          template.slug,
          template.title,
          docxPath,
          JSON.stringify(buildSsdParsedTemplate(template)),
        );
        if (!row) throw new Error(`Unable to register SSD meeting template: ${template.slug}`);
        templateIds.set(template.slug, row.id);
      }

      const insertSection = db.query<
        { id: number },
        [string, number, string, string, string, string, number]
      >(
        `INSERT INTO section_template_definitions
           (key, owner_organization_id, title, body_text, required_sources_json, required_variables_json, origin_template_id)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      );
      const sectionIds = new Map<string, number>();
      for (const section of SSD_SECTIONS) {
        const origin = SSD_MEETING_TEMPLATES.find((template) =>
          template.sectionKeys.includes(section.key),
        );
        const originId = origin && templateIds.get(origin.slug);
        if (!originId) throw new Error(`SSD section has no origin template: ${section.key}`);
        const row = insertSection.get(
          section.key,
          organization.id,
          section.title,
          section.bodyText,
          JSON.stringify(
            section.requiredSources ?? inferRequiredSources(section.title, section.bodyText),
          ),
          JSON.stringify(inferRequiredVariables(section.bodyText, section.title)),
          originId,
        );
        if (!row) throw new Error(`Unable to register SSD section template: ${section.key}`);
        sectionIds.set(section.key, row.id);
      }

      const insertStructure = db.query<
        { id: number },
        [number, number, string, string, string, number, number]
      >(
        `INSERT INTO meeting_structures
           (organization_id, base_template_id, slug, name, description, is_default, is_annual)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      );
      const insertStructureSection = db.prepare(
        "INSERT INTO meeting_structure_sections (meeting_structure_id, section_template_id, ordinal) VALUES (?, ?, ?)",
      );
      for (const template of SSD_MEETING_TEMPLATES) {
        const templateId = templateIds.get(template.slug);
        if (!templateId) throw new Error(`SSD meeting template missing: ${template.slug}`);
        const structure = insertStructure.get(
          organization.id,
          templateId,
          template.slug,
          template.title,
          template.description,
          template.slug === "first-meeting" ? 1 : 0,
          template.isAnnual ? 1 : 0,
        );
        if (!structure) throw new Error(`Unable to register SSD meeting structure: ${template.slug}`);
        template.sectionKeys.forEach((key, index) => {
          const sectionId = sectionIds.get(key);
          if (!sectionId) throw new Error(`SSD meeting structure section missing: ${key}`);
          insertStructureSection.run(structure.id, sectionId, index + 1);
        });
      }
    },
  },
  {
    id: 34,
    name: "rangeeli_mahal_templates",
    transactional: true,
    up: () => {
      const insertOrganization = db.query<{ id: number }, [string, string]>(
        "INSERT INTO organizations (slug, name) VALUES (?, ?) RETURNING id",
      );
      const organization = insertOrganization.get(RM_ORGANIZATION.slug, RM_ORGANIZATION.name);
      if (!organization) throw new Error("Unable to register RM organization");

      const insertTemplate = db.query<{ id: number }, [number, string, string, string, string]>(
        `INSERT INTO meeting_templates (organization_id, slug, title, docx_path, parsed_json)
         VALUES (?, ?, ?, ?, ?) RETURNING id`,
      );
      const templateIds = new Map<string, number>();
      for (const template of RM_MEETING_TEMPLATES) {
        const docxPath = resolve(process.cwd(), "templates", RM_ORGANIZATION.slug, template.document);
        if (!existsSync(docxPath)) throw new Error(`RM document layout missing: ${docxPath}`);
        const row = insertTemplate.get(
          organization.id,
          template.slug,
          template.title,
          docxPath,
          JSON.stringify(buildRmParsedTemplate(template)),
        );
        if (!row) throw new Error(`Unable to register RM meeting template: ${template.slug}`);
        templateIds.set(template.slug, row.id);
      }

      const insertSection = db.query<
        { id: number },
        [string, number, string, string, string, string, number]
      >(
        `INSERT INTO section_template_definitions
           (key, owner_organization_id, title, body_text, required_sources_json, required_variables_json, origin_template_id)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      );
      const sectionIds = new Map<string, number>();
      for (const section of RM_SECTIONS) {
        const origin = RM_MEETING_TEMPLATES.find((template) =>
          template.sectionKeys.includes(section.key),
        );
        const originId = origin && templateIds.get(origin.slug);
        if (!originId) throw new Error(`RM section has no origin template: ${section.key}`);
        const row = insertSection.get(
          section.key,
          organization.id,
          section.title,
          section.bodyText,
          JSON.stringify(
            section.requiredSources ?? inferRequiredSources(section.title, section.bodyText),
          ),
          JSON.stringify(inferRequiredVariables(section.bodyText, section.title)),
          originId,
        );
        if (!row) throw new Error(`Unable to register RM section template: ${section.key}`);
        sectionIds.set(section.key, row.id);
      }

      const insertStructure = db.query<
        { id: number },
        [number, number, string, string, string, number, number]
      >(
        `INSERT INTO meeting_structures
           (organization_id, base_template_id, slug, name, description, is_default, is_annual)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      );
      const insertStructureSection = db.prepare(
        "INSERT INTO meeting_structure_sections (meeting_structure_id, section_template_id, ordinal) VALUES (?, ?, ?)",
      );
      for (const template of RM_MEETING_TEMPLATES) {
        const templateId = templateIds.get(template.slug);
        if (!templateId) throw new Error(`RM meeting template missing: ${template.slug}`);
        const structure = insertStructure.get(
          organization.id,
          templateId,
          template.slug,
          template.title,
          template.description,
          template.slug === "first-meeting" ? 1 : 0,
          template.isAnnual ? 1 : 0,
        );
        if (!structure) throw new Error(`Unable to register RM meeting structure: ${template.slug}`);
        template.sectionKeys.forEach((key, index) => {
          const sectionId = sectionIds.get(key);
          if (!sectionId) throw new Error(`RM meeting structure section missing: ${key}`);
          insertStructureSection.run(structure.id, sectionId, index + 1);
        });
      }
    },
  },
];

export async function runMigrations(): Promise<void> {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`);

  const applied = new Set(
    db
      .query<{ id: number }, []>("SELECT id FROM _migrations")
      .all()
      .map((r) => r.id),
  );

  for (const m of migrations) {
    if (applied.has(m.id)) continue;
    const markApplied = () =>
      db.run("INSERT INTO _migrations (id, name) VALUES (?, ?)", [m.id, m.name]);
    if (m.transactional) {
      db.transaction(() => {
        m.up();
        markApplied();
      })();
    } else {
      await m.up();
      markApplied();
    }
    console.log(`[migrations] applied ${m.id} ${m.name}`);
  }
}
