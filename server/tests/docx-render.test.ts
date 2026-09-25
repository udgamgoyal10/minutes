// Locks in the export formatting rules. Each test asserts on the WordprocessingML
// the renderer produces, because the rules are about spacing/indent/numbering
// attributes that are invisible in extracted text.

import { describe, expect, test } from "bun:test";
import JSZip from "jszip";
import {
  LINE_115,
  LINE_150,
  NO_SPACE,
  SPACE_AFTER,
  SPACE_BEFORE,
  isTrustDeedSection,
  parseBlocks,
  renderDocx,
  sanitizeMarkdown,
  type ApprovedSection,
} from "../src/services/docx-render.ts";
import type { ParsedTemplate } from "../src/services/template-parser.ts";

const JKP_TEMPLATE = new URL("../templates/jkp/meeting-1.docx", import.meta.url).pathname;
const RGS_TEMPLATE = new URL("../templates/rgs/governing-body.docx", import.meta.url).pathname;

const EMPTY_PARSED = { sections: [] } as unknown as ParsedTemplate;

function section(partial: Partial<ApprovedSection> & { content_md: string }): ApprovedSection {
  return {
    key: partial.key ?? "some-section",
    ordinal: partial.ordinal ?? 1,
    title: partial.title ?? "Some Section",
    content_md: partial.content_md,
  };
}

async function renderBody(
  templatePath: string,
  sections: ApprovedSection[],
): Promise<{ xml: string; numbering: string }> {
  const bytes = await renderDocx({
    templatePath,
    parsed: EMPTY_PARSED,
    variables: {},
    sections,
  });
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file("word/document.xml")!.async("string");
  const numbering = await zip.file("word/numbering.xml")!.async("string");
  return { xml: xml.slice(xml.indexOf("<w:body>")), numbering };
}

/** Every <w:p> in document order, as raw XML. */
function paragraphs(xml: string): string[] {
  return xml.match(/<w:p>[\s\S]*?<\/w:p>/g) ?? [];
}

function paragraphText(p: string): string {
  return [...p.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((m) => m[1] ?? "")
    .join("")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function findParagraph(xml: string, text: string): string {
  const hit = paragraphs(xml).find((p) => paragraphText(p).includes(text));
  if (!hit) throw new Error(`no paragraph containing ${JSON.stringify(text)}`);
  return hit;
}

function spacing(p: string): { before: string; after: string; line: string } {
  const m = /<w:spacing w:before="(\d+)" w:after="(\d+)" w:line="(\d+)"/.exec(p);
  if (!m) throw new Error(`paragraph has no explicit spacing: ${p.slice(0, 200)}`);
  return { before: m[1]!, after: m[2]!, line: m[3]! };
}

function indent(p: string): { left: string; hanging: string } {
  const m = /<w:ind w:left="(\d+)" w:hanging="(\d+)"\/>/.exec(p);
  if (!m) throw new Error(`paragraph has no hanging indent: ${p.slice(0, 200)}`);
  return { left: m[1]!, hanging: m[2]! };
}

function listLevel(p: string): { ilvl: string; numId: string } {
  const m = /<w:ilvl w:val="(\d+)"\/><w:numId w:val="(\d+)"\/>/.exec(p);
  if (!m) throw new Error(`paragraph is not a list item: ${p.slice(0, 200)}`);
  return { ilvl: m[1]!, numId: m[2]! };
}

// ---------------------------------------------------------------------------

describe("line spacing", () => {
  test("body paragraphs and headings use 1.15", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Functioning of the Trust", content_md: "First paragraph.\n\nSecond paragraph." }),
    ]);
    expect(spacing(findParagraph(xml, "1. Functioning of the Trust")).line).toBe(LINE_115);
    expect(spacing(findParagraph(xml, "First paragraph.")).line).toBe(LINE_115);
    expect(spacing(findParagraph(xml, "Second paragraph.")).line).toBe(LINE_115);
  });

  test("signing authorities: sub-header 1.15, names 1.5", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({
        key: "introduction",
        title: "Introduction",
        content_md:
          "Minutes of the Meeting of the Board of Trustees held on 1 April 2026.\n\n" +
          "Trustees Present:\nAsha Sharma\nRavi Menon\n\n" +
          "Quorum\nThe quorum being present, the Chairperson called the meeting to order.",
      }),
    ]);
    expect(spacing(findParagraph(xml, "Trustees Present:")).line).toBe(LINE_115);
    expect(spacing(findParagraph(xml, "Asha Sharma")).line).toBe(LINE_150);
    expect(spacing(findParagraph(xml, "Ravi Menon")).line).toBe(LINE_150);
    // A non-attendee sub-header block stays at 1.15.
    expect(spacing(findParagraph(xml, "The quorum being present")).line).toBe(LINE_115);
  });

  test("names carry no extra paragraph spacing between them", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({
        key: "introduction",
        title: "Introduction",
        content_md: "Minutes of the Meeting.\n\nTrustees Present:\nAsha Sharma\nRavi Menon\nSunil Rao",
      }),
    ]);
    expect(spacing(findParagraph(xml, "Asha Sharma")).before).toBe(NO_SPACE);
    expect(spacing(findParagraph(xml, "Ravi Menon"))).toMatchObject({
      before: NO_SPACE,
      after: NO_SPACE,
    });
    // The block as a whole still closes with space after.
    expect(spacing(findParagraph(xml, "Sunil Rao")).after).toBe(SPACE_AFTER);
  });
});

describe("paragraph spacing around headings", () => {
  test("heading has space before and none after; first paragraph has none before", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Objectives", content_md: "Alpha paragraph.\n\nBeta paragraph.\n\nGamma paragraph." }),
    ]);
    expect(spacing(findParagraph(xml, "1. Objectives"))).toMatchObject({
      before: SPACE_BEFORE,
      after: NO_SPACE,
    });
    expect(spacing(findParagraph(xml, "Alpha paragraph."))).toMatchObject({
      before: NO_SPACE,
      after: SPACE_AFTER,
    });
    expect(spacing(findParagraph(xml, "Beta paragraph."))).toMatchObject({
      before: SPACE_BEFORE,
      after: SPACE_AFTER,
    });
    expect(spacing(findParagraph(xml, "Gamma paragraph."))).toMatchObject({
      before: SPACE_BEFORE,
      after: SPACE_AFTER,
    });
  });

  test("the rule also applies to intro sub-headings", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({
        key: "introduction",
        title: "Introduction",
        content_md: "Minutes of the Meeting.\n\nQuorum\nThe quorum being present.",
      }),
    ]);
    expect(spacing(findParagraph(xml, "Quorum"))).toMatchObject({
      before: SPACE_BEFORE,
      after: NO_SPACE,
    });
    expect(spacing(findParagraph(xml, "The quorum being present")).before).toBe(NO_SPACE);
  });
});

describe("headings", () => {
  test("bold, underlined, explicitly not italic and not coloured", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Vote of Thanks", key: "vote-of-thanks", content_md: "Thanks were recorded." }),
      section({ title: "Investments", ordinal: 2, content_md: "Investments were reviewed." }),
    ]);
    for (const title of ["Vote of Thanks", "1. Investments"]) {
      const p = findParagraph(xml, title);
      expect(p).toContain("<w:b/>");
      expect(p).toContain('<w:u w:val="single"/>');
      expect(p).toContain('<w:i w:val="0"/>');
      expect(p).not.toContain("<w:i/>");
    }
  });

  test("never borrows the template's heading style", async () => {
    // jkp/meeting-1.docx defines Heading1 with <w:i/>; rgs/* defines it blue 14pt.
    for (const template of [JKP_TEMPLATE, RGS_TEMPLATE]) {
      const { xml } = await renderBody(template, [
        section({ title: "Functioning of the Trust", content_md: "Body." }),
      ]);
      expect(xml).not.toContain('<w:pStyle w:val="Heading1"/>');
      expect(xml).not.toContain('<w:pStyle w:val="ListParagraph"/>');
    }
  });

  test("numbered headings count only numbered sections", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "First", ordinal: 1, content_md: "a" }),
      section({ title: "Vote of Thanks", key: "vote-of-thanks", ordinal: 2, content_md: "b" }),
      section({ title: "Second", ordinal: 3, content_md: "c" }),
    ]);
    const texts = paragraphs(xml).map(paragraphText);
    expect(texts).toContain("1. First");
    expect(texts).toContain("Vote of Thanks");
    expect(texts).toContain("2. Second");
  });
});

describe("bullets", () => {
  // Markers sit at 0.5", 1.0", 1.5"; the text follows 0.125" behind each one.
  test("marker at 0.5\", text 0.125\" after it, each level a further 0.5\"", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({
        title: "Activities",
        content_md: "- Top level item\n  - Nested item\n    - Deeply nested item\n- Back to top",
      }),
    ]);
    expect(indent(findParagraph(xml, "Top level item"))).toEqual({ left: "900", hanging: "180" });
    expect(indent(findParagraph(xml, "Nested item"))).toEqual({ left: "1620", hanging: "180" });
    expect(indent(findParagraph(xml, "Deeply nested item"))).toEqual({
      left: "2340",
      hanging: "180",
    });
    expect(indent(findParagraph(xml, "Back to top"))).toEqual({ left: "900", hanging: "180" });
  });

  test("the numbering definition matches the paragraph indents", async () => {
    const { xml, numbering } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Activities", content_md: "- One\n  - Two" }),
    ]);
    const { numId } = listLevel(findParagraph(xml, "One"));
    const abstractId = new RegExp(
      `<w:num w:numId="${numId}"><w:abstractNumId w:val="(\\d+)"/></w:num>`,
    ).exec(numbering)![1];
    const abstract = new RegExp(
      `<w:abstractNum w:abstractNumId="${abstractId}">[\\s\\S]*?</w:abstractNum>`,
    ).exec(numbering)![0];
    expect(abstract).toContain('<w:ind w:left="900" w:hanging="180"/>');
    expect(abstract).toContain('<w:ind w:left="1620" w:hanging="180"/>');
  });

  test("sub-bullets get their own list level", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Activities", content_md: "- Top level item\n  - Nested item\n- Back to top" }),
    ]);
    expect(listLevel(findParagraph(xml, "Top level item")).ilvl).toBe("0");
    expect(listLevel(findParagraph(xml, "Nested item")).ilvl).toBe("1");
    expect(listLevel(findParagraph(xml, "Back to top")).ilvl).toBe("0");
  });

  test("four-space and tab indentation nest the same way", async () => {
    for (const md of ["- One\n    - Two", "- One\n\t- Two"]) {
      const { xml } = await renderBody(JKP_TEMPLATE, [section({ title: "S", content_md: md })]);
      expect(listLevel(findParagraph(xml, "Two")).ilvl).toBe("1");
    }
  });

  test("uses an injected bullet definition, not the template's numId 1", async () => {
    // numId 1 is a bullet list in the JKP template but a decimal list in RGS,
    // which used to make RGS bullets export as "1. 2. 3.".
    for (const template of [JKP_TEMPLATE, RGS_TEMPLATE]) {
      const { xml, numbering } = await renderBody(template, [
        section({ title: "Activities", content_md: "- One\n  - Two" }),
      ]);
      const { numId } = listLevel(findParagraph(xml, "One"));
      expect(numId).not.toBe("1");

      const numDef = new RegExp(
        `<w:num w:numId="${numId}"><w:abstractNumId w:val="(\\d+)"/></w:num>`,
      ).exec(numbering);
      expect(numDef).not.toBeNull();
      const abstract = new RegExp(
        `<w:abstractNum w:abstractNumId="${numDef![1]}">[\\s\\S]*?</w:abstractNum>`,
      ).exec(numbering)![0];
      // Every level of the injected definition is a bullet.
      expect(abstract.match(/<w:numFmt w:val="bullet"\/>/g)).toHaveLength(9);
      expect(abstract).not.toContain('<w:numFmt w:val="decimal"/>');
      // Schema order: abstractNum definitions precede num definitions.
      expect(numbering.indexOf(abstract)).toBeLessThan(numbering.indexOf(numDef![0]));
    }
  });

  test("a blank line between items keeps one list", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Activities", content_md: "- One\n\n- Two\n\n- Three" }),
    ]);
    expect(spacing(findParagraph(xml, "Two"))).toMatchObject({
      before: NO_SPACE,
      after: NO_SPACE,
    });
    expect(spacing(findParagraph(xml, "Three")).after).toBe(SPACE_AFTER);
  });

  test("a bullet list is one spacing block", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Activities", content_md: "Lead-in.\n\n- One\n- Two\n- Three" }),
    ]);
    expect(spacing(findParagraph(xml, "One"))).toMatchObject({
      before: SPACE_BEFORE,
      after: NO_SPACE,
      line: LINE_115,
    });
    expect(spacing(findParagraph(xml, "Two"))).toMatchObject({
      before: NO_SPACE,
      after: NO_SPACE,
    });
    expect(spacing(findParagraph(xml, "Three")).after).toBe(SPACE_AFTER);
  });
});

describe("trust deed quotes", () => {
  test("clauses under Objectives of the Trust are italic", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({
        title: "Objectives of the Trust",
        content_md:
          "Main and other objects were read from the Trust Deed and compared with expenditures.\n\n" +
          "- 3 (l) To accept gifts, donations and benefactions.\n" +
          "- 3 (q) To aid or establish institutions having similar objects.",
      }),
    ]);
    expect(findParagraph(xml, "To accept gifts")).toContain("<w:i/>");
    expect(findParagraph(xml, "To aid or establish")).toContain("<w:i/>");
    // Narrative prose in the same section stays upright.
    expect(findParagraph(xml, "Main and other objects")).not.toContain("<w:i/>");
  });

  test("a quoted clause block stays italic until the quote closes", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({
        title: "Objectives of the Society",
        content_md:
          "The clauses are reproduced below.\n\n" +
          "\u201c3.\n" +
          "l) To accept gifts, donations or benefactions.\n" +
          "q) To aid institutions having similar objects.\u201d",
      }),
    ]);
    expect(findParagraph(xml, "To accept gifts")).toContain("<w:i/>");
    expect(findParagraph(xml, "To aid institutions")).toContain("<w:i/>");
  });

  test("other sections keep their bullets upright", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Camps and Workshops", content_md: "- 3 (l) A lettered looking item." }),
    ]);
    expect(findParagraph(xml, "A lettered looking item")).not.toContain("<w:i/>");
  });

  test("resolutions are bold, never italic", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({
        title: "Objectives of the Trust",
        content_md: "\u201cRESOLVED THAT the Trust be and is hereby authorised to act.\u201d",
      }),
    ]);
    expect(findParagraph(xml, "RESOLVED THAT")).not.toContain("<w:i/>");
  });

  test("section matcher", () => {
    expect(isTrustDeedSection("Objectives of the Trust")).toBe(true);
    expect(isTrustDeedSection("objects of the society")).toBe(true);
    expect(isTrustDeedSection("Objectives of the Trust:")).toBe(true);
    expect(isTrustDeedSection("Functioning of the Society")).toBe(false);
  });
});

describe("stray markup", () => {
  test("sanitizeMarkdown drops pseudo tags", () => {
    expect(sanitizeMarkdown("One</n>Two")).toBe("One\nTwo");
    expect(sanitizeMarkdown("One<br/>Two")).toBe("One\nTwo");
    expect(sanitizeMarkdown("One</strong>Two")).toBe("OneTwo");
    expect(sanitizeMarkdown("One</unknown>Two")).toBe("OneTwo");
    // A break tag at the end of a line adds nothing and must not become a
    // blank line, which would split the bullet list around it.
    expect(sanitizeMarkdown("- One</n>\n- Two")).toBe("- One\n- Two");
    // Real placeholders survive untouched.
    expect(sanitizeMarkdown("<Trustee 1> chaired.")).toBe("<Trustee 1> chaired.");
  });

  test("a trailing pseudo tag does not break a bullet list apart", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Activities", content_md: "- One</n>\n- Two\n- Three" }),
    ]);
    expect(spacing(findParagraph(xml, "Two"))).toMatchObject({
      before: NO_SPACE,
      after: NO_SPACE,
    });
  });

  test("</n> never reaches the export, red or otherwise", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Activities", content_md: "The Board met.</n>\n\nThe Board adjourned." }),
    ]);
    expect(xml).not.toContain("&lt;/n&gt;");
    expect(xml).not.toContain("</n>");
  });

  test("unfilled placeholders are still highlighted in red", async () => {
    const { xml } = await renderBody(JKP_TEMPLATE, [
      section({ title: "Activities", content_md: "<Trustee 1> chaired the meeting." }),
    ]);
    expect(xml).toContain('<w:color w:val="FF0000"/>');
    expect(xml).toContain("&lt;Trustee 1&gt;");
  });
});

describe("parseBlocks", () => {
  test("indentation drives nesting, not the bullet character", () => {
    const blocks = parseBlocks("- a\n  * b\n    + c\n  * d\n- e");
    expect(blocks).toEqual([
      {
        kind: "bullets",
        italic: undefined,
        items: [
          { text: "a", level: 0 },
          { text: "b", level: 1 },
          { text: "c", level: 2 },
          { text: "d", level: 1 },
          { text: "e", level: 0 },
        ],
      },
    ]);
  });

  test("a bold sentence is prose, a short bold line is a sub-heading", () => {
    expect(parseBlocks("**Camps Conducted**")[0]).toEqual({
      kind: "heading",
      text: "Camps Conducted",
      indent: 0,
    });
    expect(parseBlocks("**RESOLVED THAT the Trust may act.**")[0]!.kind).toBe("para");
    expect(parseBlocks("**The members discussed the proposal at length.**")[0]!.kind).toBe("para");
  });

  test("names under a signing-authority sub-header form one block", () => {
    const blocks = parseBlocks("Trustees Present:\nAsha Sharma\n- Ravi Menon", { intro: true });
    expect(blocks).toEqual([
      { kind: "heading", text: "Trustees Present:", indent: 0 },
      { kind: "names", lines: ["Asha Sharma", "Ravi Menon"] },
    ]);
  });
});
