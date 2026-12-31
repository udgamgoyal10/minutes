import { expect, test } from "bun:test";
import JSZip from "jszip";
import { parseBlocks, renderDocx } from "../src/services/docx-render.ts";
import { buildRmParsedTemplate, RM_MEETING_TEMPLATES } from "../src/services/rm-template-catalog.ts";
import { buildTemplateVariables, inferRequiredVariables } from "../src/services/template-variables.ts";

test("keeps Rangeeli Mahal's account resolutions and nested hospital details in their source agendas", () => {
  const [first, approval, adoption, flexible] = RM_MEETING_TEMPLATES.map(buildRmParsedTemplate);
  expect(first?.sections[1]?.title).toBe("General Working of the Trust");
  expect(approval?.sections[1]?.bodyText).toContain("the draft of the Balance Sheet");
  expect(approval?.sections[2]?.bodyText).toContain("authenticated by the Board");
  expect(adoption?.sections[1]?.bodyText).toContain("authorized to file Form FC-3");
  expect(adoption?.sections[4]?.key).toBe("rm_accumulation-of-under-utilized-funds");
  expect(flexible?.sections.at(-1)?.key).toBe("rm_vote-of-thanks");

  const hospital = approval!.sections.find((section) => section.key === "rm_approval-hospital-functioning")!;
  expect(parseBlocks(hospital.bodyText).some(
    (block) => block.kind === "bullets" && block.items.some((item) => item.level > 0),
  )).toBe(true);
  const scheduling = approval!.sections.find((section) => section.key === "rm_scheduling-adoption-meeting")!;
  expect(inferRequiredVariables(scheduling.bodyText)).toContain("adoption-of-annual-accounts-date");
});

test("exports all Rangeeli Mahal formats with reusable dates, addresses, and their own layouts", async () => {
  const variables = buildTemplateVariables({
    meetingDate: "2026-05-01",
    variables: {
      "office-type": "Branch Office",
      "office-address": "Example Address",
      "previous-financial-year-end": "2026-03-31",
      "financial-year": "2026–27",
      "adoption-of-annual-accounts-date": "2026-08-12",
    },
  });
  for (const template of RM_MEETING_TEMPLATES) {
    const parsed = buildRmParsedTemplate(template);
    const bytes = await renderDocx({
      templatePath: new URL(`../templates/rm/${template.document}`, import.meta.url).pathname,
      parsed,
      variables,
      sections: parsed.sections.map((section) => ({ ...section, content_md: section.bodyText })),
    });
    const zip = await JSZip.loadAsync(bytes);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("Jagadguru Kripalu Parishat - Rangeeli Mahal");
    expect(xml).toContain(template.isAnnual ? "Minutes of the Annual General Meeting" : "Minutes of the Meeting");
    expect(xml).toContain("1st day of May 2026 at its Branch Office at Example Address");
    expect(xml).not.toMatch(/\b(?:2019|2020)\b(?! Requirements| Form)/);
    expect(xml).toContain("<w:sectPr");
    if (template.slug === "approval-of-accounts") expect(xml).toContain("12th day of August 2026");
    if (template.isAnnual) expect(xml).toContain("FY 2026–27");
  }
});
