import type { ParsedSection, ParsedTemplate } from "./template-parser.ts";
import { SOURCE_CATALOG } from "./source-recommendations.ts";
import { canonicalPlaceholder, mergePlaceholders, setupPlaceholders } from "./template-variables.ts";

export const SSD_ORGANIZATION = {
  slug: "ssd",
  name: "Jagadguru Kripalu Parishat - Shyama Shyam Dham",
} as const;

function section<Key extends `ssd_${string}`>(
  key: Key,
  title: string,
  bodyText: string,
  requiredSources?: string[],
) {
  return { key, title, bodyText, requiredSources };
}

export const SSD_SECTIONS = [
  section("ssd_first-introduction", "Introduction", `Minutes of the Meeting of the Board of Trustees of Jagadguru Kripalu Parishat - Shyama Shyam Dham held on the <Day> day of <Month> <Year> at its Head Office at H.A.F. (B), Part-1, Sector-10, Dwarka Sub-City, New Delhi.

Trustees Present:
<Trustee 1>
<Trustee 2>
<Trustee 3>
In Attendance:
<Secretary>, Secretary
<Treasurer>, Treasurer
Special Invitees:
<Authorized Office Bearer> – Office Bearer
<Caretaker of Gardens> – Caretaker of Garden.

**Chairperson of the Meeting**
<Trustee 1>, Managing Trustee, took the Chair and presided over the meeting. <Managing Trustee Subject Pronoun> welcomed the other Trustees to the meeting.

Quorum
The quorum being present, the Chairperson called the meeting to order.

Notice of the Meeting
Notice of the meeting was taken as duly signed and read.

Signing of Minutes
The Chairperson was informed that the draft minutes of the previous meeting were distributed to all the members and their comments were obtained the minutes were duly recorded in the statutory period of 30 days.
Minutes of the previous meeting were placed before the Chairperson and <Managing Trustee Possessive Pronoun> signatures were duly obtained.

Approval of Proceedings
The proceedings of the last meeting were accepted and approved by the Board.`),
  section("ssd_board-introduction", "Introduction", `Minutes of the Meeting of the Board of Trustees of Jagadguru Kripalu Parishat - Shyama Shyam Dham held on the <This Meeting Date> at its <Office Type> at <Office Address>.

Trustees Present:
<Trustee 1>
<Trustee 2>
<Trustee 3>
In Attendance:
<Secretary>, Secretary
<Treasurer>, Treasurer
Special Invitees:
<Authorized Office Bearer>- Office Bearer

**Chairperson of the Meeting**
<Trustee 1>, Managing Trustee, took the Chair and presided over the meeting. <Managing Trustee Subject Pronoun> welcomed the other Trustees to the meeting.

Quorum
The quorum being present, the Chairperson called the meeting to order.

Notice of the Meeting
Notice of the meeting was taken as duly signed and read.

Signing of Minutes
The Chairperson was informed that the draft minutes of the previous meeting were distributed to all the members and their comments were obtained the minutes were duly recorded in the statutory period of 30 days.
Minutes of the previous meeting were placed before the Chairperson and <Managing Trustee Possessive Pronoun> signatures were duly obtained.

Approval of Proceedings
The proceedings of the last meeting were accepted and approved by the Board.`),
  section("ssd_annual-introduction", "Introduction", `Minutes of the Annual General Meeting of the Board of Trustees of Jagadguru Kripalu Parishat - Shyama Shyam Dham held on the <This Meeting Date> at its <Office Type> at <Office Address>.

Trustees Present:
<Trustee 1>
<Trustee 2>
<Trustee 3>
In Attendance:
<Secretary>, Secretary
<Treasurer>, Treasurer
Special Invitees:
<Authorized Office Bearer>- Office Bearer

**Chairperson of the Meeting**
<Trustee 1>, Managing Trustee, took the Chair and presided over the meeting. <Managing Trustee Subject Pronoun> welcomed the other Trustees to the meeting.

Quorum
The quorum being present, the Chairperson called the meeting to order.

Notice of the Meeting
Notice of the meeting was taken as duly signed and read.

Signing of Minutes
The Chairperson was informed that the draft minutes of the previous meeting were distributed to all the members and their comments were obtained the minutes were duly recorded in the statutory period of 30 days.
Minutes of the previous meeting were placed before the Chairperson and <Managing Trustee Possessive Pronoun> signatures were duly obtained.

Approval of Proceedings
The proceedings of the last meeting were accepted and approved by the Board.`),
  section("ssd_general-working-of-the-trust", "General Working of the Trust", `<Secretary>, Secretary, placed before the Board, a report on the general working of the Trust. The Board after expressing satisfaction took note of the same.`),
  section("ssd_objectives-of-the-trust", "Objectives of the Trust", `<Trustee 1>, Chairperson believed that to ensure strict adherence with the objectives for which the Trust has been established, there should be a reconciliation of the objectives with the money expended under various heads.

The objectives of the Trust were read from the Deed of Declaration of Public Trust & were compared with expenditures incurred.`),
  section("ssd_investments-general-authorization", "Investments – General Authorization", `<Secretary>, Secretary with the permission of the Chair brought to the notice of the Board that donations were being collected for the Trust. <Secretary Subject Pronoun> added saying that the idle funds at an opportune time can be invested in some profitable ventures so that the income can be pooled towards the fulfillment of the objectives of the Trust.

On the proposal for renewal of the general authorization in favour of <Secretary> for making investments/reinvestments/disinvestments having been put forth by <Trustee 1>, the Board after deliberations unanimously resolved the following: -

"RESOLVED THAT subject to the provisions of sub-section (5) of Section 11 of Income Tax Act, 1961 and all other applicable provisions and rules made there under, consent of the Board of Trustees be and is hereby accorded for making an investment of Trust's funds in Government Securities (issued by Central / State Govt.), Bonds including Government of India (GOI) savings bonds, Fixed Deposit Scheme or any other Fixed / Recurring / Term Deposits of various scheduled banks / financial institutions or any other like investment scheme which may otherwise be thought beneficial for the Trust."

“RESOLVED FURTHER THAT <Secretary>, Secretary be and is hereby authorized to make any such investment and to issue suitable instructions relating to Trust's investment whatsoever, to terminate, switch, renew, withdraw or deal with the invested funds and to do all such acts, deeds, and things as may be considered necessary or incidental thereto.”`),
  section("ssd_construction-general-authorization", "Facilitation of Construction Projects – General Authorization", `<Trustee 1> proposed the renewal of the general authorization granted last year to <Secretary>, Secretary for the facilitation of construction projects.

After discussion, the Board unanimously resolved as follows: -

“RESOLVED THAT <Secretary>, Secretary be and is hereby authorized, in respect of the various construction projects (ongoing and such other projects as may be sanctioned in future) of the Trust, to do all such acts, deeds, and things as may be necessary for the purchase of raw materials for construction and for carrying out day-to-day activities relating thereto and to do such other acts as may be necessary or incidental thereto.”

“RESOLVED FURTHER THAT ‘day-to-day activities in relation to construction projects would include within its scope, the following activities: -
- Appointment of architects, civil engineers, contractors, etc.
- Close monitoring, preparation of calculation sheet/s & strict adherence to quotations furnished in case project/s awarded on contract; and.
- Overall surveillance & control.”

“RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to sign all papers, documents, and deeds, etc. in relation to the aforesaid.”

“RESOLVED FURTHER THAT <Secretary>, Secretary be and is hereby directed to keep the members informed about the progress of the construction projects on a continuous basis to such extent as may be reasonable.”`),
  section("ssd_accepting-and-giving-donations", "Accepting and Giving Donations", `A discussion was carried out in respect of Point No. 18 of the Trust Deed that is reproduced thus for ready reference in the future-
18. It shall be lawful and competent for the Trustees to receive or make, transfer, gifts, donation, or provide any facility to its sister concern or other charitable organizations.

Hence, the members arrived at the following consensus: -

- Donations be accepted either in cash or kind for the fulfilment of its objects; and
- Donations in cash or kind be given to organizations having similar objects which would imply deemed accomplishment of its objects.

Furthermore, after a thorough discussion, the members resolved the following unanimously: -

“RESOLVED THAT <Secretary>, Secretary be and is hereby authorized to: -

- Issue declaration letters for the request of funds;
- Issue gift letters for receipt of funds;
- Consider the request for the issue of funds and get released payment therefor.

“RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to correspond with the organizations, undertake paperwork, act as an authorized signatory, and do such other deeds, acts, and things as may be necessary or incidental for the aforesaid purpose.”`),
  section("ssd_income-tax-representative", "Appointment of Income Tax Representative", `<Secretary>, the Secretary, educated the Board about the need for the appointment of an authorized representative to attend before any income tax authority or the appellate tribunal on behalf of the Trust. M/s R. S. Puri & Co., Chartered Accountants were considered for the same, and after due deliberations, the following was resolved: -

“RESOLVED THAT pursuant to Sub-section (1) of Section 288 of the Income Tax Act, 1961, and other applicable provisions, if any, of the said Act, M/s R. S. Puri & Co. (Chartered Accountants), an ‘accountant’ within the meaning of Sub-section (2) of the said section read with the Explanation thereto, be and is hereby appointed as an authorized representative under that Section, not being disqualified under Sub-section (4), (5) or (7) of the said section to be so appointed, to attend before any income-tax authority or the Appellate Tribunal in connection with any proceeding under that Act, with such authority, rights, obligations, and duties as are set out in the draft of the Power of Attorney to be executed in <Income Tax Representative Possessive Pronoun> favour, laid down before the meeting for its approval and initialed by the Chairman for identification.”

“RESOLVED FURTHER THAT specific Power of Attorney (Vakalatnama) in lines of the aforesaid Power of Attorney (as approved by the meeting) be executed in <Income Tax Representative Possessive Pronoun> favour for submission before the income-tax authority or the Appellate Tribunal, as the case may be, as and when required.”

“RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to carry out the formalities related thereto, if any.”`),
  section("ssd_sale-of-keshav-kunj-flats", "Authorization for Sale of Keshav Kunj Flats", `<Trustee 1> proposed the renewal of general authorization granted last year to <Secretary>, Secretary for giving authority to sell Keshav Kunj Flats purchased from Vrindavan Real Estate Pvt. Ltd. After discussion the following was resolved unanimously: -

“RESOLVED THAT <Secretary>, Secretary, be and is hereby authorized to sell the Keshav Kunj Flats for proper and adequate consideration, to receive the price thereof and to grant receipt or effectual discharge for the same, and to execute and sign and get registered the sale deeds and other deeds necessary to complete the sale.”`),
  section("ssd_daan-peti-standing-instruction", "Opening of Daan Peti – Standing Instruction.", `On the initiation of <Secretary>, Secretary in respect to standing instructions for the opening of ‘Daan Peti’ the following was resolved unanimously:

“RESOLVED THAT the ‘DAAN PETI’ kept inside the Prem Mandir be opened in the premises in the presence of <Daan Peti Individual 1>, <Daan Peti Individual 2>, and <Daan Peti Individual 3>.”
“RESOLVED FURTHER THAT the money thus received be deposited in General Fund of the Trust.”`),
  section("ssd_first-opening-of-daan-peti", "Opening of Daan Peti.", `<Secretary>, Secretary informed the Board that the ‘DAAN PETI’ kept inside Prem Mandir was opened on the premises in the presence of <Daan Peti Individual 1>, <Daan Peti Individual 2>, and <Daan Peti Individual 3> and the money thus received was deposited in General Fund of Jagadguru Kripalu Parishat - Shyama Shyam Dham on <Daan Peti Deposit Dates>.`),
  section("ssd_monitoring-outstanding-donations", "Monitoring of Outstanding donations", `<Secretary>, the Secretary, brought to the notice of the members that money was being realized/collected from outstanding collectors standing at the beginning of the year.`),
  section("ssd_financial-medical-assistance", "Financial Medical Assistance to Patients – Master Resolution.", `<Secretary>, Secretary with the permission of the Chair informed the Board that the Trust-run Charitable Hospital - Jagadguru Kripalu Chikitsalaya – Vrindavan has been successfully running since its inauguration on 18th September 2015 and patients have been benefitting from the same and are very satisfied with the treatment received. Patients visiting have very high expectations of getting completely treated and cured there. However, some cases cannot be treated at Jagadguru Kripalu Chikitsalaya – Vrindavan, and in such cases, patients have to be referred to other hospitals in Mathura, Agra, or even in Delhi. <Secretary Subject Pronoun> brought to the notice of the Board that in such situations many patients who have poor financial status request financial assistance from the Trust to bear their medical expenses to be incurred in other hospitals.

On the proposal being put forth as to providing financial medical assistance in the aforesaid situation, the Board after a thorough perusal of the proposal came to the following consensus –

“RESOLVED THAT, that since one of the Trust’s objectives is to help the poor and needy public, especially by providing medical assistance, such financial medical assistance requests shall be considered and if found genuine, assistance shall be provided to the patient and all its medical expenses hence shall be borne by the Trust.”`),
  section("ssd_garden-maintenance", "Maintenance of Garden and Prem Mandir Park Development", `<Caretaker of Gardens>, the caretaker of the gardens, was called and asked about the gardening and other details. Deliberations were carried out as to the proper caretaking and were found to be satisfactory. Expenses incurred on <Garden maintenance expenses>.`, [SOURCE_CATALOG[11]]),
  section("ssd_investment-chart", "Investment Chart", `The Investment Chart, duly initialed by the Chairperson for the purpose of identification thereof, was laid before the members. It was perused by the members; significant points of discussion were –

- Investment made in
  - Fixed Deposits out of <Funds used for new fixed deposits>.
- Re-Investment made in
  - <Funds reinvested> Fund Fixed Deposits.
- Pre - Maturity of
  - <Funds withdrawn early> Fixed Deposits.
- Maturity of
  - <Funds with matured deposits> Fixed Deposits.`),
  section("ssd_construction-progress", "Progress Report of Construction Projects.", `<Secretary>, Secretary presented before the Board, the progress reports of the construction of the <Buildings under construction>, the pending construction work at <Buildings with pending work>.
The Board perused the reports and took note of the various contracts entered; significant expenditures incurred were also taken note of; in particular, the following expenditures were noteworthy: -
- <Building 1> - Expenses incurred on <Key Expenses for Building 1>
- <Building 2> - Expenses incurred on <Key Expenses for Building 2>`, [SOURCE_CATALOG[3]]),
  section("ssd_free-distribution", "Free Distribution to Underprivileged School Children and Poor People", `<Secretary>, Secretary with the permission of the Chair informed the Board that a grand distribution program was held on <Completed Distribution Date> at Prem Mandir campus for approximately <Number of recipients> underprivileged <Recipients> from the surrounding areas of Vrindavan. Each <Recipients> was given <Items distributed> by the Jagadguru Kripalu Parishat Presidents.

<Summary of Distributions at Vrindavan Ashrams> Jagadguru Kripalu Parishat - Shyama Shyam Dham has been regularly providing year around support to these three ashrams.

The Board further went on to discuss the preparations for a grand stationary distribution program to be held for underprivileged school children of local schools in and around Vrindavan. It was decided with unanimous consent that the aforesaid distribution program shall be held on <Upcoming Distribution Date>. The Board further informed all members that as had been done in the past few years, the Trust will hold a grand warm jacket distribution program once again for the poor school children of Vrindavan in the coming winter months of November or December <Year>.

<Authorized Office Bearer> was instructed to start preparing and to make arrangements to purchase the items to be distributed and along with <Secretary>, Secretary make a list of all schools to be intimated for the distribution programs. They were further instructed to start making purchases for the grand distribution program to be held in December for underprivileged school children. The dates of the program would be decided later.`, [SOURCE_CATALOG[1]]),
  section("ssd_hospital-functioning", "Discussions as to the functioning of Jagadguru Kripalu Chikitsalaya", `<Secretary>, Secretary presented before the Board a hospital report received from <Hospital Chief Administrator>, Chief Administrator, and <Medical Superintendent>, Medical Superintendent of Jagadguru Kripalu Chikitsalaya i.r.t. all significant donations received, purchases made, expenses incurred for the hospital and to the activities pertaining to the hospital. The following were the key areas of discussion –

- General Overview
  - <Key purchases>
  - Review of expenses incurred on <Key hospital expenses for the period>
  - <New and transferred hospital staff>

- Aids and Donations - Received or Given
  - Donation–In–Kind of Homeopathy Medicines received from Jagadguru Kripalu Chikitsalaya - Rangeeli Mahal, Barsana, Chhata, District-Mathura, UP-281405, on <Barsana Medicine Donation Date> in pursuance of a request made.
  - Donation–In–Kind of <Medicine type> received from <Medicine donor> on <Medical Donation Date> in pursuance of a request made.
  - Donation Box kept in front of the temple inside Jagadguru Kripalu Chikitsalaya was opened in the presence of <Hospital Daan Peti Opener 1>, <Hospital Daan Peti Opener 2>, and <Hospital Daan Peti Opener 3> and the amount collected was deposited in Hospital Fund Bank Account of the Trust on <Hospital Daan Peti Deposit Date>.

- Camps, Seminars, and Programmes Conducted
  - <Summary of Camps, Seminars, and Programmes>

  - Topics and presentations:
    - <Topic or Presentation 1>
    - <Topic or Presentation 2>
    - <Topic or Presentation 3>`),
  section("ssd_review-of-significant-activities", "Review of Significant Activities", `The members reviewed the significant activities of the Trust. Following were the core areas of discussion: -

- <Summary of Major Purchases and Expenses>`),
  section("ssd_vote-of-thanks", "Vote of Thanks", `In the absence of any other matter to discuss, the meeting concluded with a vote of thanks to the chair.`),
  section("ssd_approval-foreign-accounts", "Approval of Annual (Foreign) Accounts for Meeting the FCRA, 2010 Requirements.", `<Secretary>, the Secretary, educated the members that in order to ensure compliance with FCRA, 2010 Form FC 3 together with the audited Balance Sheet, Income & Expenditure Account, Receipts & Payments Account, and details of receipt of foreign contribution during the year is required to be filed with the Ministry of Home Affairs. Hence, approval of the Draft Balance Sheet and Income & Expenditure A/c was proposed and the following was resolved unanimously -

“RESOLVED THAT the draft of the Balance Sheet as of <Previous Financial Year End> and the Income & Expenditure Account for the period ended on that date together with the Receipts & Payment Account, prepared for reporting under the Foreign Contribution (Regulation) Act, 2010, as placed before the Board, be and are hereby approved and the same be authenticated by the Board and be sent to the Auditors of the Trust for their report thereon and thereafter be laid before the members for adoption.”

“RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to sign the same on behalf of the Board, signifying the authentication thereof.”`),
  section("ssd_approval-accounts", "Approval of Annual Accounts", `On the proposal for approval of Annual Accounts put forth by the Chairperson following were resolved unanimously -

“RESOLVED THAT the draft of the Balance Sheet as of <Previous Financial Year End> and the Income & Expenditure Account for the period ended on that date together with the Receipts & Payment Account, as placed before the Board be and are hereby approved and the same be authenticated by the Board and be sent to the Auditors of the Trust for their report thereon and thereafter be laid before the members for adoption.”

“RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to sign the same on behalf of the Board, signifying the authentication thereof.”`),
  section("ssd_adoption-foreign-accounts", "Adoption of Annual (Foreign) Accounts", `<Secretary>, Secretary, with the permission of the Chair, laid before the members, the audited Annual (Foreign) Accounts prepared for the financial year ending on the <Previous Financial Year End>, along with the Audit Report, and the following was resolved unanimously: -

“RESOLVED THAT the Balance Sheet as of <Previous Financial Year End> and the Income & Expenditure Account for the period ended on that date together with the Receipts & Payment Account, prepared for reporting under the Foreign Contribution (Regulation) Act, 2010, along with the Auditor’s Report thereon, be and is hereby adopted.”

“RESOLVED FURTHER THAT to ensure compliance with the provisions of Foreign Contribution (Regulation) Act, 2010, <Secretary>, the Secretary, be and is hereby authorized to file Form FC 3 together with Balance Sheet, Income & Expenditure Account and Receipts & Payment Account as adopted, with Ministry of Home Affairs and do all such acts, deeds, and things as may be necessary or incidental thereto.”`),
  section("ssd_adoption-accounts", "Adoption of Annual Accounts", `<Secretary>, Secretary with the permission of the Chair, laid before the members, the Audited Annual Accounts prepared for the financial year ending on the <Previous Financial Year End>, along with the Audit Report and following was resolved unanimously: -

“RESOLVED THAT the Balance Sheet as of <Previous Financial Year End> and Income & Expenditure Account for the period ended on that date together with Receipts & Payment Account, along with Auditor’s report thereon, be and are hereby adopted.”`),
  section("ssd_appointment-of-auditors", "Appointment of Auditors - R.S. Puri & Co. - FY <Financial Year>", `On the proposal by <Secretary>, Secretary, the following resolution was unanimously resolved: -

“RESOLVED THAT M/s R.S. Puri & Co., Chartered Accountants, be and are hereby appointed Auditors of the Trust for the Financial Year <Financial Year> at remuneration that may be determined by the Board in consultation with the Auditors.”

Chairperson instructed <Secretary>, Secretary, to correspond with the Auditors and obtain their consent accordingly.`),
  section("ssd_donations-acknowledgement", "Donations - Acknowledgement", `Receipts of donations for <Funds that received donations> were duly acknowledged. Significant donors were also taken note of.

The Body expressed and acknowledged the efforts and sincerity of the workers, patrons, visitors, donors, and collectors towards the fulfillment of objects of the Trust.`),
  section("ssd_opening-of-daan-peti", "Opening of Daan Peti.", `<Secretary>, Secretary informed the Board that the ‘DAAN PETI’ kept inside Prem Mandir was opened on the premises in the presence of <Daan Peti Individual 1>, <Daan Peti Individual 2>, and <Daan Peti Individual 3> and the money thus received was deposited in the General Fund of Jagadguru Kripalu Parishat - Shyama Shyam Dham on <Daan Peti Deposit Dates>.`),
] as const;

type SsdSectionKey = (typeof SSD_SECTIONS)[number]["key"];

export type SsdMeetingTemplate = {
  slug: string;
  title: string;
  description: string;
  isAnnual: boolean;
  document: "first-meeting.docx" | "approval-of-accounts.docx" | "adoption-of-accounts.docx";
  sectionKeys: readonly SsdSectionKey[];
};

const commonClosing = [
  "ssd_garden-maintenance",
  "ssd_hospital-functioning",
  "ssd_review-of-significant-activities",
  "ssd_vote-of-thanks",
] as const;

export const SSD_MEETING_TEMPLATES: readonly SsdMeetingTemplate[] = [
  {
    slug: "first-meeting",
    title: "First Meeting",
    description: "First Board of Trustees meeting format.",
    isAnnual: false,
    document: "first-meeting.docx",
    sectionKeys: [
      "ssd_first-introduction",
      "ssd_general-working-of-the-trust",
      "ssd_objectives-of-the-trust",
      "ssd_investments-general-authorization",
      "ssd_construction-general-authorization",
      "ssd_accepting-and-giving-donations",
      "ssd_income-tax-representative",
      "ssd_sale-of-keshav-kunj-flats",
      "ssd_daan-peti-standing-instruction",
      "ssd_first-opening-of-daan-peti",
      "ssd_monitoring-outstanding-donations",
      "ssd_financial-medical-assistance",
      "ssd_garden-maintenance",
      "ssd_investment-chart",
      "ssd_construction-progress",
      "ssd_free-distribution",
      "ssd_hospital-functioning",
      "ssd_review-of-significant-activities",
      "ssd_vote-of-thanks",
    ],
  },
  {
    slug: "approval-of-accounts",
    title: "Approval of Accounts Meeting",
    description: "Board meeting to approve the draft annual accounts.",
    isAnnual: false,
    document: "approval-of-accounts.docx",
    sectionKeys: [
      "ssd_board-introduction",
      "ssd_approval-foreign-accounts",
      "ssd_approval-accounts",
      "ssd_investment-chart",
      "ssd_opening-of-daan-peti",
      ...commonClosing,
    ],
  },
  {
    slug: "adoption-of-accounts",
    title: "Adoption of Accounts Meeting",
    description: "Annual General Meeting to adopt the audited annual accounts.",
    isAnnual: true,
    document: "adoption-of-accounts.docx",
    sectionKeys: [
      "ssd_annual-introduction",
      "ssd_adoption-foreign-accounts",
      "ssd_adoption-accounts",
      "ssd_appointment-of-auditors",
      "ssd_investment-chart",
      "ssd_donations-acknowledgement",
      "ssd_opening-of-daan-peti",
      ...commonClosing,
    ],
  },
  {
    slug: "flexible-meeting",
    title: "Flexible Meeting",
    description: "Board meeting with an agenda that can be customized per meeting.",
    isAnnual: false,
    document: "first-meeting.docx",
    sectionKeys: [
      "ssd_board-introduction",
      "ssd_investment-chart",
      "ssd_construction-progress",
      "ssd_hospital-functioning",
      "ssd_review-of-significant-activities",
      "ssd_vote-of-thanks",
    ],
  },
];

const sectionsByKey = new Map(SSD_SECTIONS.map((item) => [item.key, item]));

export function buildSsdParsedTemplate(template: SsdMeetingTemplate): ParsedTemplate {
  const sections = template.sectionKeys.map((key, index): ParsedSection => {
    const item = sectionsByKey.get(key);
    if (!item) throw new Error(`SSD section missing: ${key}`);
    const placeholders = [...`${item.title}\n${item.bodyText}`.matchAll(/<([^<>\n]{2,200}?)>/g)]
      .flatMap((match) => canonicalPlaceholder(match[1]!) ?? []);
    return {
      key,
      ordinal: index + 1,
      title: item.title,
      bodyText: item.bodyText,
      bodyXml: "",
      placeholders: mergePlaceholders(placeholders),
    };
  });
  return {
    title: template.title,
    preambleText: "",
    preambleXml: "",
    globalPlaceholders: setupPlaceholders([], sections.flatMap((item) => item.placeholders)),
    sections,
  };
}
