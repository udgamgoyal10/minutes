import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import { parseBlocks, renderDocx } from "../src/services/docx-render.ts";
import {
  buildSsdParsedTemplate,
  SSD_MEETING_TEMPLATES,
  SSD_SECTIONS,
  type SsdMeetingTemplate,
} from "../src/services/ssd-template-catalog.ts";
import {
  buildTemplateVariables,
  fillTemplateText,
  inferRequiredVariables,
  setupVariableCatalog,
} from "../src/services/template-variables.ts";

describe("Shyama Shyam Dham templates", () => {
  const [first, approval, adoption, flexible] = SSD_MEETING_TEMPLATES as readonly [
    SsdMeetingTemplate, SsdMeetingTemplate, SsdMeetingTemplate, SsdMeetingTemplate,
  ];

  test("keeps account resolutions and adoption-only sections in distinct ordered agendas", () => {
    expect(SSD_MEETING_TEMPLATES.map((template) => template.sectionKeys.length)).toEqual([19, 9, 11, 6]);
    expect(flexible.document).toBe(first.document);
    expect(adoption.isAnnual).toBe(true);
    expect(approval.isAnnual).toBe(false);
    expect(new Set(SSD_SECTIONS.map((section) => section.key)).size).toBe(28);
    expect(SSD_SECTIONS.every((section) => section.key.startsWith("ssd_"))).toBe(true);
    const approved = buildSsdParsedTemplate(approval).sections;
    const adopted = buildSsdParsedTemplate(adoption).sections;
    expect(approved.slice(1, 3).every((section) => /draft .*balance sheet/i.test(section.bodyText))).toBe(true);
    expect(adopted.slice(1, 3).every((section) => /audited annual/i.test(section.bodyText))).toBe(true);
    expect(adopted[1]?.bodyText).toContain("authorized to file Form FC 3");
    expect(adopted[3]?.title).toContain("FY <Financial Year>");
    expect(adopted[5]?.key).toBe("ssd_donations-acknowledgement");
    expect(approved.some((section) => /auditors|acknowledgement/.test(section.key))).toBe(false);
  });

  test("keeps nested lists inside their parent sections and only surfaces real Setup inputs", () => {
    const sections = buildSsdParsedTemplate(flexible).sections;
    for (const key of ["ssd_investment-chart", "ssd_hospital-functioning"]) {
      const body = sections.find((section) => section.key === key)?.bodyText ?? "";
      const blocks = parseBlocks(body);
      expect(blocks.some((block) => block.kind === "bullets" &&
        block.items.some((item) => item.level > 0))).toBe(true);
    }
    const intro = sections[0]?.bodyText ?? "";
    expect(inferRequiredVariables(intro)).toEqual(expect.arrayContaining(["office-type", "office-address"]));
    const hospital = sections.find((section) => section.key === "ssd_hospital-functioning")!;
    expect(inferRequiredVariables(hospital.bodyText)).toContain("hospital-chief-administrator");
    expect(inferRequiredVariables(hospital.bodyText)).not.toContain("key-purchases");
    expect(setupVariableCatalog("ssd").find((item) => item.token === "previous-financial-year-end")?.kind).toBe("date");
  });

  test("renders each supplied layout with its meeting heading and normalized values", async () => {
    const variables = buildTemplateVariables({
      meetingDate: "2026-05-01",
      variables: {
        "office-type": "Branch Office",
        "office-address": "Example Address",
        "previous-financial-year-end": "2026-03-31",
        "financial-year": "2026–27",
      },
    });
    for (const template of [first, approval, adoption]) {
      const parsed = buildSsdParsedTemplate(template);
      const bytes = await renderDocx({
        templatePath: new URL(`../templates/ssd/${template.document}`, import.meta.url).pathname,
        parsed,
        variables,
        sections: parsed.sections.map((section) => ({ ...section, content_md: section.bodyText })),
      });
      const zip = await JSZip.loadAsync(bytes);
      const xml = await zip.file("word/document.xml")!.async("string");
      expect(xml).toContain("Jagadguru Kripalu Parishat - Shyama Shyam Dham");
      expect(xml).toContain(template.isAnnual ? "Minutes of the Annual General Meeting" : "Minutes of the Meeting");
      expect(xml).not.toContain("2018 - 2019");
      expect(xml).toContain("<w:sectPr");
      if (template === first) {
        expect(xml).toContain("1st day of May 2026");
      } else {
        expect(xml).toContain("Branch Office at Example Address");
        expect(xml).toContain(fillTemplateText("<Previous Financial Year End>", variables));
      }
      if (template === adoption) expect(xml).toContain("FY 2026–27");
    }
  });

  test("handles an empty agenda and rejects an unknown section key", () => {
    expect(buildSsdParsedTemplate({ ...flexible, sectionKeys: [] }).sections).toEqual([]);
    expect(() => buildSsdParsedTemplate({
      ...flexible,
      sectionKeys: ["ssd_unknown" as SsdMeetingTemplate["sectionKeys"][number]],
    })).toThrow("SSD section missing: ssd_unknown");
  });
});
