// Produces a finished .docx by editing a copy of the template:
//   1. Replace every <placeholder> token (header + section bodies) with the
//      variable value from variables_json.
//   2. For each section, swap the original boilerplate paragraphs with
//      paragraphs rendered from the approved section_draft markdown.
//
// Markdown subset supported: bullet lists ('- ', nested by indentation),
// GitHub-flavoured tables, bold (**…**), italic (*…*). Anything else flows as
// plain paragraphs.
//
// Every generated paragraph carries *direct* formatting and the bullet list
// uses a numbering definition injected into the template. Nothing is inherited
// from the template's own styles, because those differ per template and made
// the export non-deterministic: JKP's Heading1 style is italic while RGS's is
// blue 14pt, and numId 1 is a bullet list in jkp/meeting-1.docx but a decimal
// list in rgs/*.docx (which is why bullets used to export as "1. 2. 3.").

import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import type { ParsedTemplate } from "./template-parser.ts";
import { canonicalToken } from "./template-variables.ts";

export type ApprovedSection = {
  key: string;
  ordinal: number;
  title: string;
  content_md: string;
  template_body_text?: string;
};

// ---------------------------------------------------------------------------
// Formatting constants
// ---------------------------------------------------------------------------

// 12pt Calibri for the whole document (sz is in half-points).
const FONT =
  '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="24"/><w:szCs w:val="24"/>';

// Line spacing in 240ths of a line (w:line with w:lineRule="auto").
export const LINE_115 = "276"; // 1.15 — everything except signing authorities
export const LINE_150 = "360"; // 1.5  — names under "Trustees Present" etc.

// Paragraph spacing in twentieths of a point. These are the amounts Word's
// "Add Space Before Paragraph" (12pt) and "Add Space After Paragraph" (10pt)
// commands apply.
export const SPACE_BEFORE = "240";
export const SPACE_AFTER = "200";
export const NO_SPACE = "0";

// Bullets: marker at 0.5", text 0.125" after it, each nesting level a further
// 0.5" (so markers sit at 0.5", 1.0", 1.5" …).
const BULLET_MARKER_INDENT = 720;
const BULLET_HANGING = 180;
const BULLET_TEXT_INDENT = BULLET_MARKER_INDENT + BULLET_HANGING;
const BULLET_LEVEL_STEP = 720;
const MAX_BULLET_LEVEL = 8; // Word supports w:ilvl 0-8

// Numbered section headings sit level with the bullet markers.
const HEADING_INDENT = 720;

// Introduction sub-headers (compared case-insensitively, trailing colon
// ignored). These render bold + underlined like section headers.
const INTRO_SUBHEADERS = new Set([
  "trustees present",
  "office bearers present",
  "special invitees",
  "members",
  "members present",
  "attendees",
  "attendees present",
  "invitees present",
  "governing body members present",
  "general body members present",
  "in attendance",
  "also present",
  "chairperson",
  "quorum",
  "leave of absence",
  "notice of the meeting",
  "notice of meeting",
  "signing of minutes",
  "approval of proceedings",
  "approval of the proceedings",
]);

// Sub-header blocks listing signing authorities. Their names use 1.5 line
// spacing; the sub-header itself stays at 1.15 like every other heading.
const SIGNING_AUTHORITY_SUBHEADERS = new Set([
  "trustees present",
  "office bearers present",
  "special invitees",
  "members",
  "members present",
  "attendees",
  "attendees present",
  "invitees present",
  "governing body members present",
  "general body members present",
  "in attendance",
  "also present",
]);

// The section that reproduces clauses of the trust deed / memorandum of
// association. Its numbered and lettered clauses render in italics.
const TRUST_DEED_SECTION_RE = /^object(?:ive)?s?\s+of\s+the\s+(?:trust|society)$/i;

// Clause labels used in trust deeds: "3.", "3 (l)", "(l)", "l)", "(iii)".
const DEED_CLAUSE_RE = /^["“]?\s*(?:\d+\s*[.)]\s*)?\(?(?:\d+|[a-z]{1,4})\)?\s*[.)]\s/i;
const DEED_CLAUSE_ONLY_RE = /^["“]?\s*\d+\s*\.?\s*$/;

const RESOLUTION_RE = /^["“”']?\s*(?:RESOLVED|FURTHER\s+RESOLVED)\b/i;
const RESOLVED_FURTHER_RE = /resolved further that/gi;

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

type RenderContext = { bulletNumId: number };

export async function renderDocx(args: {
  templatePath: string;
  parsed: ParsedTemplate;
  variables: Record<string, string>;
  sections: ApprovedSection[];
}): Promise<Uint8Array> {
  const { templatePath, variables, sections } = args;
  return renderDocxBody({
    templatePath,
    variables,
    buildBody: (ctx) => blocksToWordXml(sectionsToBlocks(sections), ctx),
  });
}

export async function renderCombinedDocx(args: {
  templatePath: string;
  meetings: Array<{ heading: string; sections: ApprovedSection[] }>;
}): Promise<Uint8Array> {
  return renderDocxBody({
    templatePath: args.templatePath,
    variables: {},
    buildBody: (ctx) =>
      args.meetings
        .map((meeting, index) => {
          const blocks: Block[] = [
            { kind: "heading", text: meeting.heading, indent: 0 },
            ...sectionsToBlocks(meeting.sections),
          ];
          return `${index === 0 ? "" : pageBreakXml()}${blocksToWordXml(blocks, ctx)}`;
        })
        .join(""),
  });
}

async function renderDocxBody(args: {
  templatePath: string;
  variables: Record<string, string>;
  buildBody: (ctx: RenderContext) => string;
}): Promise<Uint8Array> {
  const buf = await readFile(args.templatePath);
  const zip = await JSZip.loadAsync(buf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) throw new Error("template missing word/document.xml");
  let xml = await docFile.async("string");

  const bulletNumId = await ensureBulletNumbering(zip);

  xml = rebuildBody(xml, args.buildBody({ bulletNumId }));

  xml = replacePlaceholders(xml, args.variables);

  xml = colorizeUnfilledPlaceholders(xml);

  zip.file("word/document.xml", xml);
  return zip.generateAsync({ type: "uint8array" });
}

function rebuildBody(xml: string, rendered: string): string {
  const m = xml.match(/(<w:body\b[^>]*>)([\s\S]*?)(<\/w:body>)/);
  if (!m) return xml;
  const bodyOpen = m[1] ?? "<w:body>";
  const bodyInner = m[2] ?? "";
  const bodyClose = m[3] ?? "</w:body>";
  const sectPrMatch = bodyInner.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>\s*$/);
  const sectPr = sectPrMatch?.[0] ?? "";
  return xml.replace(m[0], `${bodyOpen}${rendered}${sectPr}${bodyClose}`);
}

// ---------------------------------------------------------------------------
// Markdown sanitising
//
// The models occasionally emit stray pseudo-markup such as "</n>" or "<br>".
// Those tokens look exactly like unfilled <placeholder> tokens, so they used to
// survive into the export and get coloured red. Strip them before parsing.
// ---------------------------------------------------------------------------

// Tags that stand for a line break.
const BREAK_TAG = "<\\s*/?\\s*(?:br|n|nl|newline|p|lf|cr)\\s*/?\\s*>";
// A break tag already sitting at the end of a line adds nothing; dropping it
// avoids inventing a blank line that would split a bullet list in two.
const EDGE_BREAK_TAG_RE = new RegExp(`(?:${BREAK_TAG})+[ \\t]*(?=\\r?\\n|$)|^[ \\t]*(?:${BREAK_TAG})+`, "gim");
const BREAK_TAG_RE = new RegExp(BREAK_TAG, "gi");
// Inline formatting / container tags that carry no meaning here.
const INLINE_TAG_RE =
  /<\s*\/?\s*(?:div|span|li|ul|ol|em|strong|b|i|u|s|sub|sup|h[1-6]|tab|text|pre|code)\s*\/?\s*>/gi;
// Anything else that is unmistakably a closing tag, e.g. "</foo>".
const CLOSING_TAG_RE = /<\s*\/\s*[A-Za-z][A-Za-z0-9_-]*\s*>/g;

export function sanitizeMarkdown(md: string): string {
  return md
    .replace(EDGE_BREAK_TAG_RE, "")
    .replace(BREAK_TAG_RE, "\n")
    .replace(INLINE_TAG_RE, "")
    .replace(CLOSING_TAG_RE, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n");
}

// ---------------------------------------------------------------------------
// Block model
//
// Parsing produces blocks; a second pass turns blocks into XML and assigns the
// paragraph spacing, so the spacing rules live in exactly one place:
//   - every heading gets space before and no space after;
//   - the block directly below a heading gets no space before;
//   - every other block gets space before, and every block gets space after.
// ---------------------------------------------------------------------------

type BulletItem = { text: string; level: number };

type Block =
  | { kind: "heading"; text: string; indent: number }
  | { kind: "para"; text: string; bold?: boolean; italic?: boolean }
  | { kind: "names"; lines: string[] }
  | { kind: "bullets"; items: BulletItem[]; italic?: boolean }
  | { kind: "table"; rows: string[][] };

function blocksToWordXml(blocks: Block[], ctx: RenderContext): string {
  const out: string[] = [];
  let firstAfterHeading = false;

  for (const block of blocks) {
    if (block.kind === "heading") {
      out.push(headingParaXml(block.text, block.indent));
      firstAfterHeading = true;
      continue;
    }
    const before = firstAfterHeading ? NO_SPACE : SPACE_BEFORE;
    firstAfterHeading = false;

    if (block.kind === "para") {
      out.push(
        bodyParaXml(block.text, {
          before,
          after: SPACE_AFTER,
          bold: block.bold,
          italic: block.italic,
        }),
      );
      continue;
    }
    if (block.kind === "names") {
      block.lines.forEach((name, i) => {
        out.push(
          bodyParaXml(name, {
            before: i === 0 ? before : NO_SPACE,
            after: i === block.lines.length - 1 ? SPACE_AFTER : NO_SPACE,
            line: LINE_150,
            jc: "left",
          }),
        );
      });
      continue;
    }
    if (block.kind === "bullets") {
      block.items.forEach((item, i) => {
        out.push(
          bulletParaXml(item, ctx, {
            before: i === 0 ? before : NO_SPACE,
            after: i === block.items.length - 1 ? SPACE_AFTER : NO_SPACE,
            italic: block.italic,
          }),
        );
      });
      continue;
    }
    out.push(tableToWordXml(block.rows));
  }
  return out.join("");
}

// ---------------------------------------------------------------------------
// Paragraph builders
// ---------------------------------------------------------------------------

// Headings and sub-headings: bold + underlined, never italic and never
// coloured, whatever the template's own heading styles happen to say.
function headingParaXml(title: string, indent: number): string {
  const ind = indent > 0 ? `<w:ind w:left="${indent}"/>` : "";
  return (
    `<w:p><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/>` +
    `<w:spacing w:before="${SPACE_BEFORE}" w:after="${NO_SPACE}" w:line="${LINE_115}" w:lineRule="auto"/>` +
    `${ind}<w:jc w:val="left"/></w:pPr>` +
    `<w:r><w:rPr>${FONT}<w:b/><w:bCs/><w:i w:val="0"/><w:iCs w:val="0"/><w:color w:val="auto"/><w:u w:val="single"/></w:rPr>` +
    `<w:t xml:space="preserve">${xmlEscape(title)}</w:t></w:r></w:p>`
  );
}

function bodyParaXml(
  text: string,
  opts: {
    before: string;
    after: string;
    line?: string;
    jc?: string;
    bold?: boolean;
    italic?: boolean;
  },
): string {
  const line = opts.line ?? LINE_115;
  const jc = opts.jc ?? "both";
  return (
    `<w:p><w:pPr><w:spacing w:before="${opts.before}" w:after="${opts.after}" w:line="${line}" w:lineRule="auto"/>` +
    `<w:contextualSpacing w:val="0"/><w:jc w:val="${jc}"/></w:pPr>` +
    `${runsFromInline(text, { bold: opts.bold, italic: opts.italic })}</w:p>`
  );
}

function bulletParaXml(
  item: BulletItem,
  ctx: RenderContext,
  opts: { before: string; after: string; italic?: boolean },
): string {
  const level = Math.min(item.level, MAX_BULLET_LEVEL);
  const left = BULLET_TEXT_INDENT + level * BULLET_LEVEL_STEP;
  return (
    `<w:p><w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${ctx.bulletNumId}"/></w:numPr>` +
    `<w:spacing w:before="${opts.before}" w:after="${opts.after}" w:line="${LINE_115}" w:lineRule="auto"/>` +
    `<w:ind w:left="${left}" w:hanging="${BULLET_HANGING}"/>` +
    `<w:contextualSpacing w:val="0"/><w:jc w:val="left"/></w:pPr>` +
    `${runsFromInline(item.text, { italic: opts.italic })}</w:p>`
  );
}

function pageBreakXml(): string {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

function splitMarkdownTableRow(line: string): string[] {
  let text = line.trim();
  if (!text.includes("|")) return [];
  if (text.startsWith("|")) text = text.slice(1);
  if (text.endsWith("|")) text = text.slice(0, -1);
  const cells: string[] = [];
  let current = "";
  let escaped = false;
  for (const ch of text) {
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells.length >= 2 ? cells : [];
}

function isMarkdownTableSeparator(line: string): boolean {
  const cells = splitMarkdownTableRow(line);
  return cells.length >= 2 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, "")));
}

function tableCellParasXml(text: string, bold: boolean): string {
  const parts = text
    .split(/<br\s*\/?\s*>/i)
    .map((part) => part.trim())
    .filter(Boolean);
  const safeParts = parts.length ? parts : [""];
  return safeParts
    .map(
      (part) =>
        `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${LINE_115}" w:lineRule="auto"/><w:jc w:val="left"/></w:pPr>${runsFromInline(part, { bold })}</w:p>`,
    )
    .join("");
}

function tableToWordXml(rows: string[][]): string {
  if (!rows.length) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const normalized = rows.map((row) => Array.from({ length: width }, (_, i) => row[i] ?? ""));
  const borders =
    '<w:top w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:left w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:right w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="BFBFBF"/>';
  const rowXml = normalized
    .map(
      (row, rowIndex) =>
        `<w:tr>${row.map((cell) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>${tableCellParasXml(cell, rowIndex === 0)}</w:tc>`).join("")}</w:tr>`,
    )
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr>${rowXml}</w:tbl>`;
}

// ---------------------------------------------------------------------------
// Section → blocks
// ---------------------------------------------------------------------------

function isIntroSection(key: string): boolean {
  return key === "introduction" || key.endsWith("-introduction");
}

export function isTrustDeedSection(title: string): boolean {
  return TRUST_DEED_SECTION_RE.test(normalizeHeaderText(title));
}

function sectionsToBlocks(sections: ApprovedSection[]): Block[] {
  const sorted = [...sections].sort((a, b) => a.ordinal - b.ordinal);
  const blocks: Block[] = [];
  let counter = 0;

  for (const section of sorted) {
    const md = sanitizeMarkdown(section.content_md);
    if (isIntroSection(section.key)) {
      // No "Introduction" heading; the body carries its own sub-headers.
      blocks.push(...parseBlocks(md, { intro: true }));
      continue;
    }
    const unnumbered =
      section.key === "vote-of-thanks" || /\bvote of thanks\b/i.test(section.title);
    const heading = unnumbered ? section.title : `${(counter += 1)}. ${section.title}`;
    blocks.push({ kind: "heading", text: heading, indent: HEADING_INDENT });
    blocks.push(...parseBlocks(md, { deedQuotes: isTrustDeedSection(section.title) }));
  }
  return blocks;
}

// ---------------------------------------------------------------------------
// Markdown → blocks
// ---------------------------------------------------------------------------

type ParseOptions = {
  // Introduction: bold opening paragraph, recognised sub-headers, and the
  // signing-authority name lists at 1.5 line spacing.
  intro?: boolean;
  // "Objectives of the Trust": the deed clauses quoted underneath render in
  // italics.
  deedQuotes?: boolean;
};

function normalizeHeaderText(s: string): string {
  return s
    .trim()
    .replace(/[:：]\s*$/, "")
    .toLowerCase();
}

function isFullyBold(line: string): boolean {
  return /^\*\*[\s\S]+\*\*$/.test(line) && !line.slice(2, -2).includes("**");
}

function stripSurroundingBold(line: string): string {
  return isFullyBold(line) ? line.slice(2, -2) : line;
}

// A fully bold standalone line is a sub-heading unless it reads like a
// sentence: resolutions are bold prose, not headings.
function isSubHeadingLine(line: string): boolean {
  if (!isFullyBold(line)) return false;
  const text = stripSurroundingBold(line).trim();
  if (!text || text.length > 80) return false;
  if (RESOLUTION_RE.test(text)) return false;
  return !/[.!?;,]$/.test(text);
}

function indentWidth(line: string): number {
  let width = 0;
  for (const ch of line) {
    if (ch === " ") width += 1;
    else if (ch === "\t") width += 4;
    else break;
  }
  return width;
}

// Maps a bullet's indentation onto a nesting level using a stack of the widths
// seen so far, so "- ", "  - " and "    - " become levels 0, 1 and 2 whether
// the model indents by two spaces, four spaces or a tab.
function bulletLevel(width: number, stack: number[]): number {
  while (stack.length > 0 && width < stack[stack.length - 1]!) stack.pop();
  if (stack.length === 0 || width > stack[stack.length - 1]!) stack.push(width);
  return stack.length - 1;
}

function isDeedClauseLine(text: string): boolean {
  return DEED_CLAUSE_ONLY_RE.test(text) || DEED_CLAUSE_RE.test(text);
}

function opensQuote(text: string): boolean {
  return /^["“]/.test(text);
}

function closesQuote(text: string): boolean {
  return /["”][\s.,;:]*$/.test(text);
}

export function parseBlocks(md: string, opts: ParseOptions = {}): Block[] {
  const lines = md.split(/\r?\n/);
  const blocks: Block[] = [];

  let bullets: BulletItem[] = [];
  let bulletIndents: number[] = [];
  let names: string[] = [];
  let inSigningBlock = false;
  let firstParagraphDone = false;
  let inDeedQuote = false;

  const flushBullets = () => {
    if (!bullets.length) return;
    blocks.push({ kind: "bullets", items: bullets, italic: opts.deedQuotes || undefined });
    bullets = [];
    bulletIndents = [];
  };
  const flushNames = () => {
    if (!names.length) return;
    blocks.push({ kind: "names", lines: names });
    names = [];
  };
  const flush = () => {
    flushBullets();
    flushNames();
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i] ?? "";
    const line = raw.trim();
    if (!line) {
      // A blank line ends a name list but not a bullet list: markdown allows
      // blank lines between items of the same list, and splitting there would
      // put paragraph spacing in the middle of the list.
      flushNames();
      inSigningBlock = false;
      continue;
    }

    const tableHeader = splitMarkdownTableRow(line);
    if (tableHeader.length && isMarkdownTableSeparator(lines[i + 1] ?? "")) {
      flush();
      inSigningBlock = false;
      const rows = [tableHeader];
      i += 2;
      while (i < lines.length) {
        const row = splitMarkdownTableRow(lines[i] ?? "");
        if (!row.length) break;
        rows.push(row);
        i += 1;
      }
      i -= 1;
      blocks.push({ kind: "table", rows });
      continue;
    }

    const bulletMatch = /^[-*+]\s+/.exec(line);
    if (bulletMatch) {
      const text = line.slice(bulletMatch[0].length);
      // Inside a signing-authority block a bulleted name is still just a name.
      if (inSigningBlock) {
        flushBullets();
        names.push(text);
        continue;
      }
      flushNames();
      bullets.push({ text, level: bulletLevel(indentWidth(raw), bulletIndents) });
      continue;
    }
    flushBullets();

    const norm = normalizeHeaderText(line);
    const isSubHeader =
      (opts.intro && INTRO_SUBHEADERS.has(norm)) || isSubHeadingLine(line);
    if (isSubHeader) {
      flushNames();
      inSigningBlock = SIGNING_AUTHORITY_SUBHEADERS.has(norm);
      inDeedQuote = false;
      blocks.push({ kind: "heading", text: stripSurroundingBold(line).trim(), indent: 0 });
      continue;
    }

    if (inSigningBlock) {
      names.push(line);
      continue;
    }
    flushNames();

    if (opts.intro && !firstParagraphDone) {
      // Opening "Minutes of the (Annual) Meeting …" paragraph is bold.
      firstParagraphDone = true;
      blocks.push({ kind: "para", text: line, bold: true });
      continue;
    }

    let italic = false;
    if (opts.deedQuotes) {
      if (inDeedQuote) {
        italic = true;
        if (closesQuote(line)) inDeedQuote = false;
      } else if (isDeedClauseLine(line)) {
        italic = true;
        if (opensQuote(line) && !closesQuote(line)) inDeedQuote = true;
      } else if (opensQuote(line) && !RESOLUTION_RE.test(line)) {
        italic = true;
        if (!closesQuote(line)) inDeedQuote = true;
      }
    }
    blocks.push({ kind: "para", text: line, italic: italic || undefined });
  }

  flush();
  return blocks;
}

// ---------------------------------------------------------------------------
// Bullet numbering
//
// Templates disagree about what numId 1 means, so inject a private multilevel
// bullet definition and use its id. Ids are picked above everything already in
// the template's numbering part.
// ---------------------------------------------------------------------------

const BULLET_CHARS: Array<{ char: string; font: string }> = [
  { char: "\uF0B7", font: "Symbol" }, // •
  { char: "o", font: "Courier New" },
  { char: "\uF0A7", font: "Wingdings" }, // ▪
];

const EMPTY_NUMBERING_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:numbering>';

function bulletDefinitionXml(abstractId: number, numId: number): { abstract: string; num: string } {
  const levels = Array.from({ length: MAX_BULLET_LEVEL + 1 }, (_, i) => {
    const bullet = BULLET_CHARS[i % BULLET_CHARS.length]!;
    const left = BULLET_TEXT_INDENT + i * BULLET_LEVEL_STEP;
    return (
      `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="bullet"/>` +
      `<w:lvlText w:val="${xmlEscape(bullet.char)}"/><w:lvlJc w:val="left"/>` +
      `<w:pPr><w:ind w:left="${left}" w:hanging="${BULLET_HANGING}"/></w:pPr>` +
      `<w:rPr><w:rFonts w:ascii="${bullet.font}" w:hAnsi="${bullet.font}" w:hint="default"/></w:rPr></w:lvl>`
    );
  }).join("");
  return {
    abstract: `<w:abstractNum w:abstractNumId="${abstractId}"><w:multiLevelType w:val="hybridMultilevel"/>${levels}</w:abstractNum>`,
    num: `<w:num w:numId="${numId}"><w:abstractNumId w:val="${abstractId}"/></w:num>`,
  };
}

function maxId(xml: string, re: RegExp): number {
  let max = -1;
  let m: RegExpExecArray | null;
  re.lastIndex = 0;
  while ((m = re.exec(xml))) max = Math.max(max, Number(m[1]));
  return max;
}

async function ensureBulletNumbering(zip: JSZip): Promise<number> {
  const file = zip.file("word/numbering.xml");
  const xml = file ? await file.async("string") : EMPTY_NUMBERING_XML;
  if (!file) await registerNumberingPart(zip);

  const abstractId = maxId(xml, /<w:abstractNum\s+w:abstractNumId="(\d+)"/g) + 1;
  const numId = maxId(xml, /<w:num\s+w:numId="(\d+)"/g) + 1;
  const { abstract, num } = bulletDefinitionXml(abstractId, numId);

  // Schema order: every <w:abstractNum> must precede every <w:num>.
  const firstNum = xml.search(/<w:num\s+w:numId=/);
  const withAbstract =
    firstNum >= 0
      ? `${xml.slice(0, firstNum)}${abstract}${xml.slice(firstNum)}`
      : xml.replace("</w:numbering>", `${abstract}</w:numbering>`);
  zip.file("word/numbering.xml", withAbstract.replace("</w:numbering>", `${num}</w:numbering>`));
  return numId;
}

// Adds the content-type override and document relationship a freshly created
// numbering part needs. Every shipped template already has one; this keeps a
// template without numbering from producing a file Word refuses to open.
async function registerNumberingPart(zip: JSZip): Promise<void> {
  const types = zip.file("[Content_Types].xml");
  const rels = zip.file("word/_rels/document.xml.rels");
  if (!types || !rels) return;
  const [typesXml, relsXml] = await Promise.all([types.async("string"), rels.async("string")]);
  if (!typesXml.includes('PartName="/word/numbering.xml"')) {
    zip.file(
      "[Content_Types].xml",
      typesXml.replace(
        "</Types>",
        '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>',
      ),
    );
  }
  if (!relsXml.includes('Target="numbering.xml"')) {
    zip.file(
      "word/_rels/document.xml.rels",
      relsXml.replace(
        "</Relationships>",
        '<Relationship Id="rIdMinutesNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>',
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Placeholders
// ---------------------------------------------------------------------------

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function replacePlaceholders(xml: string, vars: Record<string, string>): string {
  const lookup = new Map<string, string>();
  for (const [k, v] of Object.entries(vars)) {
    lookup.set(canonicalToken(k), v);
  }
  return xml.replace(/&lt;([^<>&\n]{2,200}?)&gt;/g, (full, raw: string) => {
    const key = canonicalToken(raw);
    const v = lookup.get(key);
    return v != null && v !== "" ? xmlEscape(v) : full;
  });
}

// A token only counts as an unfilled placeholder when it reads like one: it
// must start with a letter or digit, so stray markup such as "</n>" is never
// highlighted.
const PLACEHOLDER_TOKEN_RE = /^&lt;[A-Za-z0-9][^&]{0,199}?&gt;$/;

// Wrap any remaining <placeholder> tokens in a red-coloured run so unfilled
// values stand out in the exported Word document. Operates run-by-run; a run's
// text node cannot contain raw angle brackets (they are XML-escaped), so we
// match the escaped &lt;…&gt; form inside <w:t> nodes and split the run.
function colorizeUnfilledPlaceholders(xml: string): string {
  const RUN_RE =
    /<w:r\b[^>]*>(<w:rPr>[\s\S]*?<\/w:rPr>)?(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)<\/w:r>/g;
  return xml.replace(
    RUN_RE,
    (full, rPr: string | undefined, tOpen: string, text: string, tClose: string) => {
      if (!/&lt;[A-Za-z0-9][^&]{0,199}?&gt;/.test(text)) return full;
      const rpr = rPr ?? "";
      const redRpr = rpr
        ? rpr.replace("</w:rPr>", '<w:color w:val="FF0000"/></w:rPr>')
        : '<w:rPr><w:color w:val="FF0000"/></w:rPr>';
      // Split the text into placeholder vs. plain segments, preserving order.
      const segments = text.split(/(&lt;[^&]{1,200}?&gt;)/).filter((s) => s.length > 0);
      return segments
        .map((seg) => {
          const isPlaceholder = PLACEHOLDER_TOKEN_RE.test(seg);
          const pr = isPlaceholder ? redRpr : rpr;
          return `<w:r>${pr}${tOpen}${seg}${tClose}</w:r>`;
        })
        .join("");
    },
  );
}

// ---------------------------------------------------------------------------
// Inline runs
// ---------------------------------------------------------------------------

function runsFromInline(
  text: string,
  opts: { bold?: boolean; italic?: boolean } = {},
): string {
  // very small inline parser for **bold** and *italic*
  type Run = { text: string; bold: boolean; italic: boolean };
  const runs: Run[] = [];
  let i = 0;
  let bold = false;
  let italic = false;
  let buf = "";
  const push = () => {
    if (!buf) return;
    runs.push({ text: buf, bold: bold || !!opts.bold, italic: italic || !!opts.italic });
    buf = "";
  };
  while (i < text.length) {
    if (text.startsWith("**", i)) {
      push();
      bold = !bold;
      i += 2;
      continue;
    }
    if (text[i] === "*") {
      push();
      italic = !italic;
      i += 1;
      continue;
    }
    buf += text[i]!;
    i += 1;
  }
  push();

  // "resolved further that" is always bold, wherever it appears.
  const expanded: Run[] = [];
  for (const run of runs) {
    RESOLVED_FURTHER_RE.lastIndex = 0;
    if (run.bold || !RESOLVED_FURTHER_RE.test(run.text)) {
      expanded.push(run);
      continue;
    }
    RESOLVED_FURTHER_RE.lastIndex = 0;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = RESOLVED_FURTHER_RE.exec(run.text))) {
      if (m.index > last) expanded.push({ ...run, text: run.text.slice(last, m.index) });
      expanded.push({ ...run, text: m[0], bold: true });
      last = m.index + m[0].length;
    }
    if (last < run.text.length) expanded.push({ ...run, text: run.text.slice(last) });
  }

  return expanded
    .map((r) => {
      const rpr = `<w:rPr>${FONT}${r.bold ? "<w:b/>" : ""}${r.italic ? "<w:i/>" : ""}</w:rPr>`;
      return `<w:r>${rpr}<w:t xml:space="preserve">${xmlEscape(r.text)}</w:t></w:r>`;
    })
    .join("");
}
