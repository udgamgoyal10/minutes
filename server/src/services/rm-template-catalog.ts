import type { ParsedSection, ParsedTemplate } from "./template-parser.ts";
import { SOURCE_CATALOG } from "./source-recommendations.ts";
import { canonicalPlaceholder, mergePlaceholders, setupPlaceholders } from "./template-variables.ts";

export const RM_ORGANIZATION = {
  slug: "rm",
  name: "Jagadguru Kripalu Parishat - Rangeeli Mahal",
} as const;

function section<Key extends `rm_${string}`>(
  key: Key,
  title: string,
  bodyText: string,
  requiredSources?: string[],
) {
  return { key, title, bodyText, requiredSources };
}

export const RM_SECTIONS = [
  section("rm_board-introduction", "Introduction", `Minutes of the Meeting of the Board of Trustees of Jagadguru Kripalu Parishat - Rangeeli Mahal held on the <Day> day of <Month> <Year> at its <Office Type> at <Office Address>.

**Trustees Present:**
<Trustee 1>
<Trustee 2>
<Trustee 3>
**Also, in Attendance:**
<Secretary>, Secretary
<Treasurer>, Treasurer
**Chairperson of the Meeting**
<Trustee 1>, Managing Trustee, took the Chair and presided over the meeting. <Managing Trustee Subject Pronoun> welcomed the other Trustees to the meeting.
**Quorum**
The quorum being present, the Chairperson called the meeting to order.
**Notice of the Meeting**
Notice of the meeting was taken as duly signed and read.
**Signing of Minutes**
The Chairperson was informed that the draft minutes of the previous meeting were distributed to all the members and their comments were obtained the minutes were duly recorded in the statutory period of 30 days.
Minutes of the previous meeting were placed before the Chairperson and <Managing Trustee Possessive Pronoun> signatures were duly obtained.
**Approval of Proceedings**
The proceedings of the last meeting were accepted and approved by the Board.`),
  section("rm_general-working-of-the-trust", "General Working of the Trust", `<Secretary>, Secretary, presented <Secretary Possessive Pronoun> annual report on the overall functioning of the Trust, which was reviewed and acknowledged by the Board with satisfaction.
As is customary at the first meeting of the Trust each year, the Secretary further presented the annual welfare and infrastructure requirements for the current year. <Secretary Subject Pronoun> emphasized the necessity of procuring essential clothing items and other welfare essentials for the Trust's inmates.
<Secretary Subject Pronoun> further highlighted the requirement for [Summarized list of requirements for comfortable environment] to ensure a comfortable and healthy environment for inmates, patients, staff, and visitors.`),
  section("rm_objectives-of-the-trust", "Objectives of the Trust", `<Trustee 1>, the Chairperson underscored the importance of maintaining strict alignment with the Trust's objectives. <Managing Trustee Subject Pronoun> recommended reconciling these objectives with expenditures across various categories to ensure financial accountability.
To facilitate this, the objectives outlined in the Trust's Deed of Declaration were reviewed and compared with the expenses incurred.`),
  section("rm_investments-general-authorization", "Investments – General Authorization", `On the proposal for renewal of the general authorization in favour of <Secretary> for making investments/reinvestments/disinvestments having been put forth by <Trustee 1>, the Board after deliberations unanimously resolved the following: -

"RESOLVED THAT subject to the provisions of sub-section (5) of Section 11 of Income Tax Act, 1961 and all other applicable provisions and rules made there under, consent of the Board of Trustees be and is hereby accorded for making investment of Trust's funds in Government Securities (issued by Central / State Govt.), Bonds including Government of India (GOI) savings bonds, Fixed Deposit Scheme or any other Fixed / Recurring / Term Deposits of various scheduled banks / financial institutions or any other investment scheme which may otherwise be considered beneficial for the Trust."

"RESOLVED FURTHER THAT <Secretary>, Secretary be and is hereby authorized to make/place any such investment(s) and to issue suitable instructions relating to Trust’s investment(s) whatsoever, to terminate, switch, renew, withdraw or deal with the invested funds and to do all such acts, deeds and things as may be considered necessary or incidental thereto for the betterment of the Trust."`),
  section("rm_construction-general-authorization", "Facilitation of Construction Projects – General Authorization", `<Trustee 1>, Chairperson proposed renewal of general authorization granted last year to <Secretary>, Secretary for facilitation of construction projects.

After discussion, the Board unanimously resolved as follows: -

“RESOLVED THAT <Secretary>, Secretary be and is hereby authorized, in respect of the various construction projects (ongoing and such other projects as may be sanctioned in future) of the Trust, to do all such acts, deeds, and things as may be necessary for the purchase of raw materials for construction and for carrying out day-to-day activities relating thereto and to do such other acts as may be necessary or incidental thereto.

RESOLVED FURTHER THAT ‘day-to-day activities in relation to construction projects’ would include within its scope, the following activities: -
- Appointment of architects, civil engineers, contractors, etc.
- Close monitoring, preparation of calculation sheet/s & strict adherence to quotations furnished in case project/s awarded on contract; and.
- Overall surveillance & control.

RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby
- directed to act in accordance with the instructions of <Trustee 1> in respect of the above; and
- authorized to sign all papers, documents, and deeds, etc. in relation to the aforesaid duty.

RESOLVED FURTHER THAT <Secretary>, Secretary be and is hereby directed to keep the members informed about the progress of the construction projects on a continuous basis to such extent as may be reasonable.”`),
  section("rm_accepting-and-giving-donations", "Accepting and Giving Donations", `<Secretary>, the Secretary, brought to the notice of the Board that the Trust time to time requires funds for its corpus, corpus endowment, hospital, and general funds. Discussions were carried out i.r.t. Point 6 Sub-point (g) & Point 7(j) of the Deed of Declaration of Public Trust.

Hence, the members arrived at the following consensus: -
- Donations be accepted either in cash or kind for the fulfilment of its objects; and
- Donations in cash or kind be given to its sister concerns and other charitable organizations having similar objects which would imply deemed accomplishment of its objects.
Furthermore, after a thorough discussion, the members resolved the following unanimously: -
“RESOLVED THAT <Secretary>, Secretary be and is hereby authorized to: -
- Issue declaration letters for the request of funds;
- Issue gift letters for receipt of funds;
- Consider the request for the issue of funds and get released payment therefor.

RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to correspond with the organizations, undertake paperwork, act as an authorized signatory, and do such other deeds, acts, and things as may be necessary or incidental for the aforesaid purpose.”`),
  section("rm_financial-medical-assistance", "Financial Medical Assistance to Patients – Master Resolution", `<Secretary>, Secretary with the permission of the Chair educated the Board that the Trust run Charitable Hospital - Jagadguru Kripalu Chikitsalaya – Barsana has been running successfully for quite a few years and patients have very high expectations of getting completely treated and cured there. However, some cases cannot be treated in Jagadguru Kripalu Chikitsalaya – Barsana, and in such cases, patients have to be referred to other hospitals in Chhata, Kosi, Mathura, Agra, or even Delhi. <Secretary Subject Pronoun> brought to the notice of the Board that in such situations many patients who have poor financial status request financial assistance from the Trust to bear their medical expenses to be incurred in other hospitals.

On the proposal being put forth as to providing financial medical assistance in the aforesaid situation, the Board after a thorough perusal of the proposal came to the following consensus –

“RESOLVED THAT, that since one of the Trust’s objectives is to help the poor and needy public, especially by providing medical assistance, such financial medical assistance requests shall be considered and if found genuine, assistance shall be provided to the patient and all its medical expenses hence shall be borne by the Trust.”`),
  section("rm_income-tax-representative", "Appointment of Income Tax Representative", `<Secretary>, the Secretary, educated the Board about the need for the appointment of an authorised representative to attend before any income tax authority or the appellate tribunal on behalf of the Trust. M/s R. S. Puri & Co., Chartered Accountants were considered for the same and after due deliberations, the following were resolved: -

“RESOLVED THAT pursuant to Sub-section (1) of Section 288 of the Income Tax Act, 1961, and other applicable provisions, if any, of the said Act, M/s R. S. Puri & Co. (Chartered Accountants), an ‘accountant’ within the meaning of Sub-section (2) of the said section read with the Explanation thereto, be and is hereby appointed as an authorised representative under that Section, not being disqualified under Sub-section (4), (5) or (7) of the said section to be so appointed, to attend before any income-tax authority or the Appellate Tribunal in connection with any proceeding under that Act, with such authority, rights, obligations, and duties as are set out in the draft of the Power of Attorney to be executed in his favour, laid down before the meeting for its approval and initialed by the Chairman for identification.

RESOLVED FURTHER THAT specific Power of Attorney (Vakalatnama) in lines of the aforesaid Power of Attorney (as approved by the meeting) be executed in his favour for submission before the income-tax authority or the Appellate Tribunal, as the case may be, as and when required.

RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to carry out the formalities related thereto, if any.”`),
  section("rm_daan-peti-standing-instructions", "Opening and Management of Daan Peti Collections - Standing Instructions", `<Trustee 1>, the Chairperson informed the Board that since the inauguration of Kirti Mandir, donation boxes (Daan Peti) have been placed outside the Grabh Grah (Sanctum). After a thorough discussion among the Board Members regarding the standard procedures for opening these donation boxes, the following resolutions were unanimously passed:
Kirti Mandir Daan Peti
“RESOLVED THAT the Daan Peti placed outside the Grabh Grah (Sanctum) of Kirti Mandir shall be opened within the premises of Kirti Mandir in the presence of <Secretary>, the Secretary and <Accountant>, the Accountant.
RESOLVED FURTHER THAT the collected funds shall be deposited into the General Fund Account of the Trust - Jagadguru Kripalu Parishat - Rangeeli Mahal.”
Additionally, upon <Secretary>, the Secretary’s request for guidelines regarding the Daan Peti kept in the Hospital premises, the following resolution was unanimously passed:
Hospital Daan Peti
“RESOLVED THAT the Daan Peti located within the premises of Jagadguru Kripalu Chikitsalaya – Barsana shall be opened on-site in the presence of <Hospital Daan Peti Opener 1> and <Hospital Daan Peti Opener 2>
RESOLVED FURTHER THAT the collected funds shall be deposited into the General Fund of the Trust - Jagadguru Kripalu Parishat – Rangeeli Mahal.”`),
  section("rm_monitoring-outstanding-donations", "Monitoring of Outstanding donations", `<Treasurer>, the Treasurer, brought to the notice of the members that money was being realized/collected from outstanding collectors standing at the beginning of the year.`),
  section("rm_livestock-maintenance", "Maintenance of Livestock", `The Chairperson presented a livestock report, prepared by <Caretaker of Livestock>, the caretaker. The proper maintenance of the livestock was confirmed to the members' satisfaction. The Board also noted the purchase of cattle feed, such as [Cattle feed purchased] for livestock upkeep.`),
  section("rm_garden-maintenance", "Maintenance of Garden", `<Secretary>, the Secretary presented before the Board a Garden Report prepared by <Caretaker of Gardens>, the caretaker of the gardens. Deliberations were carried out as to the proper caretaking of the gardens and were found to be satisfactory. The purchase of [Garden supplies purchased] for garden development was taken note of.`, [SOURCE_CATALOG[11]]),
  section("rm_public-utility-and-relief", "Activities for General Public Utility and Relief to Poor", `A discussion was carried out with respect to Point 5 Sub-Point (c) of the Deed of Declaration of Public Trust, hereinafter reproduced for reference –
“5. The Objectives of the Trust
c) To take up medical, educational, social, or other such projects or activities that are found essential from time to time for general public utility.”
The Chairperson drawing attention, put forth that the idle funds of the Trust, keeping in view of the objectives laid down in the aforesaid point, be utilized for the following purposes: -
- Providing Medical Aids
- Arranging Bhandara, Blood Donation Camps, Eye Camps, etc.
- Festivities
- Incurring Village Development Expenses & other such activities.

After due deliberation, the proposal was unanimously accepted.`),
  section("rm_first-investment-chart", "Investment Chart", `An Investment Chart, duly initialed by the Chairperson for identification purposes, was presented to the members for review. The members examined the chart, and the following significant points were discussed:
- Investments Made: Allocation of Fixed Deposits from the [Funds from which investments were made].
- Full Maturities: Maturity of Fixed Deposit Investments in [Funds from which maturity].`),
  section("rm_first-hospital-functioning", "Discussions as to the Functioning of Jagadguru Kripalu Chikitsalaya - Barsana", `The Chairperson presented a hospital report to the Board, prepared by <Medical Superintendent>, Medical Superintendent of Jagadguru Kripalu Chikitsalaya - Barsana, detailing the hospital's recent activities. The key discussions included:
- Medicine Donations: Various donors contributed medicines on <Medical Donation Date> for free distribution to Hospital patients, with each donor duly acknowledged.
- Medical Expense Review: A review of medical expenses incurred from [Dates covered by the medical expense review] was conducted in relation to patient medical requests.`, [SOURCE_CATALOG[4], SOURCE_CATALOG[6]]),
  section("rm_first-review-of-significant-activities", "Review of Significant Activities", `The members reviewed the key activities undertaken by the Trust, with discussions focusing on the following core areas:

Financial & Administrative Matters
- Receipt of Interest on Income Tax Refund for Assessment Year <Assessment Year> amounting to [Separate income tax refund amounts] respectively, totaling [Total income tax refund amount].
- [Separate bullets for review of key expenses, review of key payments]
Donations
- The Daan Peti placed outside the sanctum of Kirti Mandir was opened within the premises on <Daan Peti Opening Date> in the presence of <Secretary> (Secretary) and <Accountant> (Accountant).
Infrastructure & Maintenance
- [Separate bullets for procurement, purchase, purchase and installation]`),
  section("rm_vote-of-thanks", "Vote of Thanks", `In the absence of any other matter to discuss, the meeting concluded with a vote of thanks to the chair.`),
  section("rm_approval-foreign-accounts", "Approval of Annual (Foreign) Accounts for Meeting the FCRA, 2010 Requirements", `<Secretary>, Secretary, educated the members that in order to ensure compliance with FCRA, 2010 Form FC-3 together with the audited Balance Sheet, Income & Expenditure Account, Receipts & Payments Account and details of receipt of foreign contribution during the year is required to be filed with the Ministry of Home Affairs. Hence, approval of the Draft Balance Sheet and Income & Expenditure A/c was proposed and following was resolved unanimously-

“RESOLVED THAT the draft of the Balance Sheet as at <Previous Financial Year End> and the Income & Expenditure Account for the period ended on that date together with the Receipts & Payment Account, prepared for reporting under the Foreign Contribution (Regulation) Act, 2010, as placed before the Board, be and are hereby approved and the same be authenticated by the Board and be sent to the Auditors of the Trust for their report thereon and thereafter be laid before the members for adoption.

RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to sign the same on behalf of the Board, signifying the authentication thereof.”`),
  section("rm_approval-accounts", "Approval of Annual Accounts", `On proposal for approval of Annual Accounts put forth by the Chairperson following were resolved unanimously-

“RESOLVED THAT the draft of the Balance Sheet as at <Previous Financial Year End> and the Income & Expenditure Account for the period ended on that date together with the Receipts & Payment Account, as placed before the Board be and are hereby approved and the same be authenticated by the Board and be sent to the Auditors of the Trust for their report thereon and thereafter be laid before the members for adoption.

RESOLVED FURTHER THAT <Secretary>, Secretary, be and is hereby authorized to sign the same on behalf of the Board, signifying the authentication thereof.”`),
  section("rm_donations-acknowledgement", "Donations - Acknowledgement", `Receipts of donations for [Funds in which donations were received] were duly acknowledged. Significant donors were also taken note of.

The Body expressed and acknowledged the efforts and sincerity of the workers, patrons, visitors, donors, and collectors towards the fulfillment of objects of the Trust`),
  section("rm_approval-investment-chart", "Investment Chart", `An Investment Chart, duly initialed by the Chairperson for identification purposes, was presented to the members for review. The members examined the chart, and the following significant points were discussed:
Investments Made In:
- Fixed deposits from the [Names of funds within which fixed deposits were made].
- Government of India (GOI) Bonds from the [Names of funds within which GOI bonds were made].
Renewal of Investments Made In:
- Fixed deposits from the [Names of funds within which fixed deposits were renewed].
- Government of India (GOI) Bonds from the [Names of funds within which GOI bonds were renewed].
Maturity of:
- Fixed deposits from the [Names of funds within which fixed deposits matured].
- Government of India (GOI) Bonds from the [Names of funds within which GOI bonds matured].`),
  section("rm_approval-hospital-functioning", "Discussion on the Functioning of Jagadguru Kripalu Chikitsalaya, Barsana", `<Secretary>, Secretary, presented a hospital report from <Medical Superintendent>, Medical Superintendent of Jagadguru Kripalu Chikitsalaya, Barsana, to the Board. The report provided insights into various hospital activities, highlighting the following key areas:
Donations – In Kind (Medicines Received)
- Donation-in-Kind of Medicines were received from Jagadguru Kripalu Chikitsalaya, Shyama Shyam Dham, Vrindavan, Mathura, in pursuance of requests made, as detailed below:
  - On [Date] – [Rupee value]
  - On [Date] – [Rupee value]
  - …
- Donation-in-Kind of Medicines were also received from various donors on <Medical Donation Date> for free distribution to patients of Jagadguru Kripalu Chikitsalaya, Barsana. Each donor was duly acknowledged.
Donations – In Kind (Medicines Given)
- Donation-in-Kind of Medicines valued at [Value of the medicine donation] was given on [Date of the medicine donation] to [Recipient organization and address] in pursuance of request made.
- Donation-in-Kind of Medicines valued at [Value of the medicine donation] was given on [Date of the medicine donation] to [Recipient organization and address] in pursuance of request made.
- …
Medical Expenses Review
- Review of Medical Expenses incurred from [Months between meetings] for patients in pursuance of medical requests made.
Infrastructure & Maintenance
- [Separate bullets for procurement, purchase, purchase and installation]
The Board reviewed and acknowledged the hospital report and all the above activities with satisfaction.`, [SOURCE_CATALOG[4], SOURCE_CATALOG[6]]),
  section("rm_approval-review-of-significant-activities", "Review of Significant Activities", `The members reviewed the key activities of the Trust, focusing on the following areas:
Donations Received – In Kind
- [Summary of donations received in kind with date, item, value, donor]
Donations Given – In Kind
- [Summary of donations given in kind with date, item, value, and recipient]
Solar Energy & Electrical Infrastructure
- [Bullet list summary of purchased items]
Infrastructure & Maintenance
- [Separate bullets for procurement, purchase, purchase and installation, expenses review]
Livestock Maintenance
- [Separate bullets for procurement, purchase, purchase and installation, expenses review, change in caretaker]
Garden Maintenance & Development
- [Separate bullets for procurement, purchase, purchase and installation, expenses review, change in caretaker]
The Board reviewed and acknowledged all the above significant activities with satisfaction.`),
  section("rm_scheduling-adoption-meeting", "Holding of Meeting for Adoption of Annual Accounts", `<Secretary>, Secretary, with the permission of the Chair, educated the Board about the need to hold a meeting for the Adoption of the audited annual accounts after the submission of their report by the auditors. A meeting was called for on the <Adoption of Annual Accounts Day> day of <Adoption of Annual Accounts Month> <Adoption of Annual Accounts Year> at its [Office type] at [Office address] with the consent of the Trustees.`),
  section("rm_annual-introduction", "Introduction", `Minutes of the Annual General Meeting of the Board of Trustees of Jagadguru Kripalu Parishat - Rangeeli Mahal held on the <Day> day of <Month> <Year> at its <Office Type> at <Office Address>.

**Trustees Present:**
<Trustee 1>
<Trustee 2>
<Trustee 3>
**Also, in Attendance:**
<Secretary>, Secretary
<Treasurer>, Treasurer
**Chairperson of the Meeting**
<Trustee 1>, Managing Trustee, in pursuance of Point 7 of the Trust Deed, took the Chair and presided over the meeting. <Managing Trustee Subject Pronoun> welcomed all the Trustees to the meeting.
**Quorum**
The quorum being present, the Chairperson called the meeting to order.
**Notice of the Meeting**
Notice of the meeting was taken as duly signed and read.
**Signing of Minutes**
The Chairperson was informed that the draft minutes of the previous meeting were distributed to all the members and their comments were obtained the minutes were duly recorded in the statutory period of 30 days.
Minutes of the previous meeting were placed before the Chairperson and <Managing Trustee Possessive Pronoun> signatures were duly obtained.
**Approval of Proceedings**
The proceedings of the last meeting were accepted and approved by the Board.`),
  section("rm_adoption-foreign-accounts", "Adoption of Annual (Foreign) Accounts", `<Secretary>, Secretary, with the permission of the Chair laid before the members, the audited Annual (Foreign) Accounts prepared for the financial year ending on <Previous Financial Year End>, along with the Audit Report and following was resolved unanimously: -

“RESOLVED THAT the Balance Sheet as at <Previous Financial Year End> and the Income & Expenditure Account for the period ended on that date together with the Receipts & Payment Account, prepared for reporting under the Foreign Contribution (Regulation) Act, 2010, along with the Auditors Report thereon, be and is hereby adopted.

RESOLVED FURTHER THAT to ensure compliance with the provisions of Foreign Contribution (Regulation) Act, 2010, <Secretary>, Secretary, be and is hereby authorized to file Form FC-3 together with Balance Sheet, Income & Expenditure Account and Receipts & Payment Account as adopted, with Ministry of Home Affairs and do all such acts, deeds and things as may be necessary or incidental thereto.”`),
  section("rm_adoption-accounts", "Adoption of Annual Accounts", `<Secretary>, Secretary with the permission of the Chair laid before the members, the Audited Annual Accounts prepared for the financial year ending on <Previous Financial Year End>, along with the Audit Report and following was resolved unanimously: -

“RESOLVED THAT the Balance Sheet as at <Previous Financial Year End> and Income & Expenditure Account for the period ended on that date together with Receipts & Payment Account, along with Auditor’s report thereon, be and are hereby adopted.”`),
  section("rm_appointment-of-auditors", "Appointment of Auditors - R.S. Puri & Co. - FY <Financial Year>", `On proposal by <Secretary>, Secretary, the following resolution was unanimously resolved: -

“RESOLVED THAT M/s R.S. Puri & Co., Chartered Accountants, be and are hereby appointed Auditors of the Trust for the Financial Year <Financial Year> at remuneration that may be determined by the Board in consultation with the Auditors.”

Chairperson instructed <Secretary>, Secretary, to correspond with the Auditors and obtain their consent accordingly.`),
  section("rm_accumulation-of-under-utilized-funds", "Accumulation of under-utilized funds U/s 11(2) of Income Tax Act, 1961", `The Secretary, <Secretary> with the permission of the Managing Trustee brought to the notice of the members that in compliance of Option U/S 11(2) out of the income of the Trust for the previous year, relevant to the assessment year <Assessment Year> an amount [Accumulation of funds amount and percentage] of the Trust, such sum as is available at the end of the previous year should be accumulated or set apart till the previous year ending in order to enable the members to accumulate the sufficient funds for carrying out the following purposes of the Trust: -

- Revenue Expenditure
RESOLVED THAT, the amount so accumulated would be utilized for the specified purposes within the time stipulated by law.

RESOLVED FURTHER THAT, the Managing Trustee, <Trustee 1> authorized the Secretary, <Secretary> to file an application of exercising of option U/S 11(2) with the Income Tax Department.`),
  section("rm_adoption-investment-chart", "Investment Chart", `The Investment Chart, duly initialed by the Chairperson for identification, was presented to the members for review. After careful examination, the key points discussed included:
Investments Made In:
- Fixed deposits from the [Names of funds within which fixed deposits were made].
- Government of India (GOI) Bonds from the [Names of funds within which GOI bonds were made].
Renewal of Investments Made In:
- Fixed deposits from the [Names of funds within which fixed deposits were renewed].
- Government of India (GOI) Bonds from the [Names of funds within which GOI bonds were renewed].
Maturity of:
- Fixed deposits from the [Names of funds within which fixed deposits matured].
- Government of India (GOI) Bonds from the [Names of funds within which GOI bonds matured].`),
  section("rm_adoption-review-of-significant-activities", "Review of Significant Activities", `The members reviewed the significant activities of the Trust, with discussions centered on the following core areas:
Financial & Administrative Matters
- [Separate bullets for review of key expenses, review of key payments]
Solar Energy & Electrical Infrastructure
- [Bullet list summary of purchased items]`),
] as const;

type RmSectionKey = (typeof RM_SECTIONS)[number]["key"];

export type RmMeetingTemplate = {
  slug: string;
  title: string;
  description: string;
  isAnnual: boolean;
  document: "first-meeting.docx" | "approval-of-accounts.docx" | "adoption-of-accounts.docx";
  sectionKeys: readonly RmSectionKey[];
};

export const RM_MEETING_TEMPLATES: readonly RmMeetingTemplate[] = [
  {
    slug: "first-meeting",
    title: "First Meeting",
    description: "First Board of Trustees meeting format.",
    isAnnual: false,
    document: "first-meeting.docx",
    sectionKeys: [
      "rm_board-introduction",
      "rm_general-working-of-the-trust",
      "rm_objectives-of-the-trust",
      "rm_investments-general-authorization",
      "rm_construction-general-authorization",
      "rm_accepting-and-giving-donations",
      "rm_financial-medical-assistance",
      "rm_income-tax-representative",
      "rm_daan-peti-standing-instructions",
      "rm_monitoring-outstanding-donations",
      "rm_livestock-maintenance",
      "rm_garden-maintenance",
      "rm_public-utility-and-relief",
      "rm_first-investment-chart",
      "rm_first-hospital-functioning",
      "rm_first-review-of-significant-activities",
      "rm_vote-of-thanks",
    ],
  },
  {
    slug: "approval-of-accounts",
    title: "Approval of Accounts Meeting",
    description: "Board meeting to approve the draft annual accounts.",
    isAnnual: false,
    document: "approval-of-accounts.docx",
    sectionKeys: [
      "rm_board-introduction",
      "rm_approval-foreign-accounts",
      "rm_approval-accounts",
      "rm_donations-acknowledgement",
      "rm_approval-investment-chart",
      "rm_approval-hospital-functioning",
      "rm_approval-review-of-significant-activities",
      "rm_scheduling-adoption-meeting",
      "rm_vote-of-thanks",
    ],
  },
  {
    slug: "adoption-of-accounts",
    title: "Adoption of Accounts Meeting",
    description: "Annual General Meeting to adopt the audited annual accounts.",
    isAnnual: true,
    document: "adoption-of-accounts.docx",
    sectionKeys: [
      "rm_annual-introduction",
      "rm_adoption-foreign-accounts",
      "rm_adoption-accounts",
      "rm_appointment-of-auditors",
      "rm_accumulation-of-under-utilized-funds",
      "rm_adoption-investment-chart",
      "rm_adoption-review-of-significant-activities",
      "rm_vote-of-thanks",
    ],
  },
  {
    slug: "flexible-meeting",
    title: "Flexible Meeting",
    description: "Board meeting with an agenda that can be customized per meeting.",
    isAnnual: false,
    document: "first-meeting.docx",
    sectionKeys: [
      "rm_board-introduction",
      "rm_first-investment-chart",
      "rm_donations-acknowledgement",
      "rm_first-hospital-functioning",
      "rm_first-review-of-significant-activities",
      "rm_vote-of-thanks",
    ],
  },
];

const sectionsByKey = new Map(RM_SECTIONS.map((item) => [item.key, item]));

export function buildRmParsedTemplate(template: RmMeetingTemplate): ParsedTemplate {
  const sections = template.sectionKeys.map((key, index): ParsedSection => {
    const item = sectionsByKey.get(key);
    if (!item) throw new Error(`RM section missing: ${key}`);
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
    globalPlaceholders: setupPlaceholders(
      [],
      sections.flatMap((item) => item.placeholders),
      RM_ORGANIZATION.slug,
    ),
    sections,
  };
}
