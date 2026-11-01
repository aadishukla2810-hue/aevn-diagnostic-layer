# AEVN sensitive-content detection catalog

Research catalog, 8 October 2026. This is a **candidate rule catalog**, not a claim that the installed recorder implements every row. A [versioned executable subset](../privacy-rules/README.md) now exists in source. It is designed for on-device, pre-encode masking of a reviewable video. No detector may send a candidate value to a remote verifier or a cloud AI model. Reddit discussions helped identify real work surfaces; official sources below inform the data classes. The proposed triggers and masking choices are AEVN design recommendations, not rules supplied or validated by Reddit. A company selects the regulated and confidential workspace packs appropriate to its operations.

## How a rule becomes an automatic block

The trigger is a **combination of signals**, not a global blacklist of words. `FIELD` means browser DOM semantics or a native Accessibility control and its visible bounds; `VALUE` means locally recognized text plus a format validator or high-confidence issuer prefix; `CONTEXT` means a nearby label, document type, app, route category, or structured record header; `SURFACE` means a known sensitive app, workspace, or document class; `POLICY` is an administrator's company-specific classifier. No field values, raw OCR text, screenshots, URLs, or window titles are written to a detection log.

`M` masks the smallest value/field rectangle; `R` masks the sensitive record or document region while leaving navigation and workflow controls; `S` withholds the visible app/page region and resumes when the sensitive surface closes. A whole-display hold is a fallback only when the affected region cannot be isolated safely. A `POLICY` rule is installed once by the organization, not approved by each worker for each action. Uncertain OCR needs corroborating signals before a larger mask; the number of signals alone does not prove sensitivity. A recognized secret format can trigger `M` on its own. Inspection failures must have a distinct reason and retry path, not silently turn into permanent black video. None of these actions are a cryptographic hash of screen pixels.

The default global set should be narrow: credentials, payment authentication data, strongly validated financial/identity numbers, known vaults, and worker-excluded sites. Regulated-record packs are enabled for the organization's sector. Proprietary-document packs need the organization's own policy because the same drawing, price, or contract may be the workflow evidence AEVN is meant to capture. Plain names, emails, invoice numbers, words such as “password,” and ordinary code examples are never sufficient alone to black out an entire screen.

There are **162 protection cases across 13 areas** below. These are not 162 independent detectors: a credential detector is reused in a spreadsheet, support ticket, terminal and notification. `M/R` or `R/S` means choose the narrowest safe action using verified layout and policy. Until that choice, its detector adapter and its tests exist, the row is a requirement, not an executable rule. A document class or app route must come from a maintained integration or explicit company policy; we cannot reliably infer it from one heading or the employee's department.

### 1. Credentials and account takeover — security / IT / every department

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| C01 | Password input | `FIELD` type=password or secure native field | M |
| C02 | Revealed password | Field remains sensitive after show/hide toggle | M |
| C03 | Passphrase and master-password field | `FIELD` label/autocomplete + visible value | M |
| C04 | One-time SMS/email code | `FIELD` one-time-code or code label + short value | M |
| C05 | Authenticator/TOTP code | `SURFACE` authenticator or `CONTEXT` + six/eight-digit value | M/S |
| C06 | Recovery or backup codes | Recovery label + code list/format | R |
| C07 | MFA enrollment seed or QR | Enrollment/secret-key context + QR/seed region | R |
| C08 | API key | Issuer-specific prefix or key field; generic high-entropy string needs context | M |
| C09 | OAuth access/refresh token | Token field, JSON key, URL fragment or issuer format | M |
| C10 | Session cookie / bearer header | Cookie/authorization key plus nontrivial value | M |
| C11 | JWT or signed assertion | Token structure and auth context; do not mask every three-dot string | M |
| C12 | Cloud access-key pair | Provider prefix plus associated secret/key label | M |
| C13 | PEM/private-key block | BEGIN PRIVATE KEY delimiter and contiguous block | R |
| C14 | SSH private key | Private-key header or key file preview | R |
| C15 | Database password / connection string | URI/user/password fields in config or terminal | M |
| C16 | Webhook signing secret | Signing-secret label or service-specific prefix | M |
| C17 | Encryption/signing key material | Key material label + structured or high-entropy value | M/R |
| C18 | Client secret / service-account JSON | Client-secret or private-key JSON member | M/R |
| C19 | Password manager or Keychain vault | Known app bundle or vault route | S |
| C20 | Account-reset link | Reset/invite URL containing token or code | M |
| C21 | Device enrollment / recovery key | Enrollment or recovery context + long code | M |
| C22 | Security challenge answers | Challenge-answer field or response document | M |

### 2. Payment, banking and tax — finance / AP / AR / treasury / checkout

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| F01 | Full payment-card number | Payment field, or plausible issuer/length + Luhn + payment context; checksum alone can match unrelated IDs | M |
| F02 | Card verification code | CVV/CVC/CID field or label near value | M |
| F03 | Cardholder PIN / PIN block | PIN field or payment-terminal context | M/S |
| F04 | Full magnetic-stripe/chip track data | Track markers or payment file format | R |
| F05 | Bank-account number | Account label plus country-specific format; not any long number | M |
| F06 | Routing / sort / transit number | Banking context plus format validator | M |
| F07 | IBAN | Country-specific checksum and length | M |
| F08 | Wire/ACH beneficiary instructions | Payment-instruction document + account/routing fields | R |
| F09 | Vendor payout or payroll bank details | Payout/payroll form and bank-field semantics | M |
| F10 | Bank-statement account identifiers | Statement header plus account number | M |
| F11 | Taxpayer identifiers | Country-specific format with tax context | M |
| F12 | Tax-return identity block | Return document type plus taxpayer identity fields | R |
| F13 | Merchant settlement account | PSP payout/settlement context + account fields | M |
| F14 | Loan/mortgage application identity block | Application type plus applicant identifier fields | R |
| F15 | Crypto wallet seed/private key | Seed-word sequence, WIF/private-key format or wallet import screen | R/S |
| F16 | Payment processor admin credentials | Credential rule inside payment admin surface | M/S |

The [PCI Security Standards Council](https://www.pcisecuritystandards.org/glossary/) distinguishes cardholder data from sensitive authentication data, including verification codes, PIN data, and track data. Its [FAQ](https://www.pcisecuritystandards.org/faqs/1533/) explains why authentication data merits especially strong handling. Reddit closing-workflow discussions show that [wire instructions and account details](https://www.reddit.com/r/RealEstate/comments/1nfgh42/realtor_wire_fraud_alert_theyre_editing_our_emails/) are exposed outside a dedicated payment form, so document and email surfaces matter too.

### 3. Personal identity and private life — cross-sector

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| P01 | National ID / SSN equivalent | Jurisdiction-specific validator plus ID label | M |
| P02 | Passport number | Passport document/field plus country format | M |
| P03 | Driver-license number | License document/field plus jurisdiction format | M |
| P04 | National insurance / benefits ID | Country-specific format plus benefit context | M |
| P05 | Date of birth tied to a person | DOB field within regulated record; date alone is insufficient | M |
| P06 | Full home address tied to regulated record | Address field in patient, student, HR or KYC context | M |
| P07 | Personal contact details in bulk export | Column headers + rows, not a lone work email | R |
| P08 | Photograph of identity document | Known ID-upload/verification viewer; recognized document layout and ID fields as supporting signals | R |
| P09 | Handwritten or electronic signature | Known signature box in ID, contract or payment context; not arbitrary handwriting detection | M |
| P10 | Biometric enrollment image/template | Biometric enrollment surface or template label | S |
| P11 | Background/credit check report | Report title or verified vendor route | R/S |
| P12 | Immigration or visa number | Immigration document type + ID field | M/R |
| P13 | Child/minor identity record | Minor indicator plus person record | R |
| P14 | Personal email or messaging account | Worker exclusion or reliably mapped personal account/profile; host alone does not distinguish work and personal mail | S |
| P15 | Personal health/financial portal | Known personal portal or excluded account/profile; not every healthcare/finance employee's work app | S |
| P16 | Account-recovery or identity-verification answers | Verification flow and response fields | M |

The [NIST PII guide](https://csrc.nist.gov/pubs/sp/800/122/final) treats identification risk as contextual; a date, address, or email alone is not always enough for a blanket mask. A [Reddit sysadmin discussion about screen recording](https://www.reddit.com/r/sysadmin/comments/l63j06) specifically raises accidental capture of private email, medical portals, and communications with a lawyer.

### 4. Healthcare and insurance — clinic / hospital / payer

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| H01 | Patient chart identity panel | EHR surface + patient identifiers | R |
| H02 | Medical-record number | MRN field or chart header | M |
| H03 | Diagnosis and treatment tied to a patient | EHR chart/clinical document context | R |
| H04 | Medication list tied to a patient | Chart medication panel | R |
| H05 | Lab/pathology results tied to a patient | EHR lab/result panel | R |
| H06 | Mental-health or therapy notes | Document/workspace class | S |
| H07 | Sexual/reproductive-health record | Document/workspace class | S |
| H08 | Genetic test result | Document/workspace class | S |
| H09 | Medical image with patient overlay | DICOM/viewer identity overlay | M/R |
| H10 | Health-plan/member number | Insurance member field | M |
| H11 | Claim or billing record identifying patient | Claim header/identity plus medical service | R |
| H12 | Appointment list with identifiable patients | Schedule in clinical context | R |
| H13 | Telehealth encounter with patient identity | Telehealth surface or call recording | S |
| H14 | Clinical inbox or referral attachment | EHR referral class + identifiers | R |

HHS defines protected health information as [individually identifiable health information in any medium](https://www.hhs.gov/hipaa/for-professionals/privacy/laws-regulations/index.html?pubDate=20250430); it is broader than a password or record number. A [health-IT Reddit discussion](https://www.reddit.com/r/healthIT/comments/1ryr8qm/how_are_you_managing_unauthorized_clinical/) shows why ambient capture during actual clinical work is a special risk. These rows are product defaults to review with a healthcare customer, not a statement that masking alone establishes HIPAA compliance.

### 5. People and payroll — HR / recruiting / management

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| R01 | Employee master identity record | HRIS route/form + employee identifiers | R |
| R02 | Individual compensation and bonus | Salary/bonus field on named employee record | M |
| R03 | Payroll register or payslip | Payroll document type + employee rows | R |
| R04 | Employee bank and tax fields | Payroll field semantics and value validator | M |
| R05 | Performance review | HRIS document type or review route | R |
| R06 | Disciplinary/investigation file | Employee-relations document class | S |
| R07 | Medical leave / disability accommodation | Leave/accommodation record class | S |
| R08 | Benefits enrollment details | Benefits form plus dependent/health fields | R |
| R09 | Background-check report | Vendor/report class | S |
| R10 | Candidate résumé with personal identifiers | ATS résumé viewer | R |
| R11 | Offer letter and negotiation details | Offer-document class | R |
| R12 | Immigration and right-to-work documents | Document type and ID fields | R |
| R13 | Termination/severance matter | HR document class | S |
| R14 | Employee emergency contacts | HRIS emergency-contact panel | R |

Reddit HR practitioners discuss [restricted compensation access](https://www.reddit.com/r/humanresources/comments/p5geuj/hiding_compensation_data_from_hr/) and [performance/disciplinary documentation](https://www.reddit.com/r/humanresources/comments/1rnmw8w/documenting_discussionsdisciplines_ok/). These are useful surface-discovery signals; tenant policy decides which HR documents are fully withheld.

### 6. Education — schools / universities / training providers

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| E01 | Student roster and identifiers | SIS roster route and mapped identity columns | M/R |
| E02 | Grades and transcripts tied to students | Gradebook/transcript view with student records | R |
| E03 | Individual education / special-education plan | IEP document class or protected SIS section | R/S |
| E04 | Student discipline record | Discipline/incident section of a student record | R |
| E05 | Guardian contacts and custody restrictions | Guardian/custody section in SIS | R |
| E06 | School nurse and student health record | Health-office record class | R/S |
| E07 | Safeguarding or abuse report | Safeguarding workspace/classification | S |
| E08 | Financial aid and family income details | Aid application section with financial fields | R |
| E09 | Disability and examination accommodations | Accommodation section or classified document | R |
| E10 | Unreleased exam, answer key or assessment bank | Company-designated restricted exam repository/viewer | R/S |

Education-record identification includes direct and indirect identifiers according to the [U.S. Department of Education](https://studentprivacy.ed.gov/content/personally-identifiable-information-education-records). A [teacher discussion](https://www.reddit.com/r/Teachers/comments/1q2tt31/confidential_student_information/) illustrates the range of information available in student systems. E10 is a confidentiality policy choice, separate from personal-data protection.

### 7. Legal and compliance — law firms / in-house counsel / investigations

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| L01 | Confidential client/legal correspondence | Classified matter workspace or protected mail folder | R/S |
| L02 | Legal advice, litigation strategy and work product | Matter/document classification supplied by organization | R/S |
| L03 | Deposition or witness interview content | Protected evidence/transcript viewer | R |
| L04 | Witness, victim and informant identity | Mapped identity fields in protected case record | M/R |
| L05 | Sealed or restricted case documents | Verified document-access label or restricted repository | S |
| L06 | Nonpublic settlement terms | Restricted negotiation/matter document class | R |
| L07 | Immigration/family-law client narratives | Protected matter type and content pane | R/S |
| L08 | Client trust-account and payment identifiers | Client-account ledger fields + finance validators | M |
| L09 | Investigative exhibits and discovery attachments | Restricted evidence collection/viewer | R/S |
| L10 | Whistleblower/reporting-person details | Protected reporting portal and identity/narrative pane | R/S |

Legal practitioners describe [manual removal of client identifiers](https://www.reddit.com/r/legaltech/comments/1qtd1h8/how_are_legal_teams_handling_sensitive_data_when/) and [confidentiality concerns beyond names](https://www.reddit.com/r/legaltech/comments/1rg2m7t/how_are_people_actually_handling_confidentiality/). A text pattern cannot decide legal privilege; these rules need the firm's classification. Removing a name does not make the surrounding case narrative safe by itself.

### 8. Customer operations — support / sales / customer success / marketing

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| O01 | Credentials pasted into tickets/chat | Existing credential detector in message body or attachment | M/R |
| O02 | Customer ID/verification attachment | Verification attachment type and preview pane | R |
| O03 | Support authentication answers | Identity-check form and answer fields | M |
| O04 | Bulk CRM contact export | Export/table view + mapped personal-data columns | M/R |
| O05 | Customer home/contact details in order record | Order schema and identity/contact fields under customer-data policy | M |
| O06 | Private customer circumstances in case notes | Company-mapped restricted notes field; prose alone insufficient | R |
| O07 | Customer screenshot showing protected information | Local OCR/field-context rules inside bounded attachment preview | M/R |
| O08 | Nonpublic account negotiations and contract terms | Restricted deal/document classification | R |
| O09 | Audience lists containing sensitive personal segments | Protected audience/export schema and identity columns | R |
| O10 | Customer fraud, dispute or investigation evidence | Restricted case type and evidence pane | R/S |

These are proposed applications of the identity, credential and company-policy rules to customer work, not claims that every CRM record should be hidden. Keep task state, routing, timestamps and non-identifying business process controls visible where safe. Customer identity columns and confidential notes need separate decisions.

### 9. Engineering and IT — development / operations / security / data teams

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| T01 | Secrets in environment/config files | Recognized config keys/secret signatures and value spans | M |
| T02 | Secrets exposed in terminal commands or output | Credential assignment/header/URI rules in rendered terminal text | M |
| T03 | Browser developer-tools authentication values | Cookie, request-header or storage panel + credential key/value | M |
| T04 | Production personal data in logs | Structured log field schema + identity validators/policy | M/R |
| T05 | Production database result rows | Known sensitive table/column mapping, not every SQL query | M/R |
| T06 | Data export, database dump or memory-dump preview | Classified production-data viewer/file context | R/S |
| T07 | Kubernetes/VPN/service connection credentials | Known credential fields, embedded key blocks or connection URI | M/R |
| T08 | CI/CD variables and signing material | Secret-variable panel or signing-key artifact preview | M/R |
| T09 | HAR/network trace containing tokens and payloads | HAR/request schema; apply credential and customer-data rules | M/R |
| T10 | Unpublished vulnerability or incident-response material | Restricted security case/repository classification | R/S |

The [sysadmin password-spreadsheet discussion](https://www.reddit.com/r/sysadmin/comments/1dznxia/admin_says_they_require_user_passwords_and_store/) is a useful reminder that sensitive values appear in ordinary documents and output, not only login forms. These cases reuse common detectors across surfaces. Base64-looking text, a UUID, an IP address or a source-code editor alone does not justify a mask.

### 10. Manufacturing, science and procurement — engineering / R&D / purchasing

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| M01 | Restricted CAD/technical drawing | Company-classified project or document in CAD/PLM viewer | R/S |
| M02 | Proprietary formulation or process recipe | Restricted recipe/formula record class | R |
| M03 | Restricted machine settings and production parameters | Company-mapped protected settings panel | R |
| M04 | Supplier confidential specification or NDA material | Supplier document classification | R |
| M05 | Confidential bill of materials and component costs | Restricted BOM column/document policy | M/R |
| M06 | Unpublished experimental results or research notebook | Protected study/project classification | R/S |
| M07 | Clinical/research subject linkage table | Participant identity/pseudonym linking schema | R |
| M08 | Controlled design or technical-data workspace | Organization-designated restricted workspace | S |
| M09 | Sealed bids and supplier negotiation prices | Restricted procurement round/quote fields | M/R |
| M10 | Restricted facility/security layout | Protected drawing/map classification | R/S |

A [mechanical-engineering discussion about sharing detailed drawings](https://www.reddit.com/r/MechanicalEngineering/comments/1bkemc3/) shows why document scope matters. These are policy-dependent controls: automatically hiding every drawing, machine screen, price or purchase order would remove the workflow AEVN needs to understand. Labels must be obtained from a trusted app integration or company configuration, not guessed from the appearance of a drawing.

### 11. Property, insurance and financial services — brokers / agents / underwriting

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| B01 | Tenant identity and screening documents | Tenant-screening record or attachment class | R |
| B02 | Applicant income, assets and supporting statements | Loan/rental application evidence pane | R |
| B03 | Closing/escrow wire instructions | Closing document type + account and routing fields | M/R |
| B04 | Door, lockbox and property-access codes | Access-code field in property/maintenance context | M |
| B05 | Insurance member/policy identifier tied to a person | Policy record schema and identifier fields | M |
| B06 | Insurance claim medical/personal evidence | Claims evidence class and person-linked content | R |
| B07 | Underwriting health/lifestyle/risk answers | Underwriting questionnaire field mapping | R |
| B08 | KYC/AML identity evidence and screening reports | KYC/AML verification or investigation workspace | R/S |
| B09 | Financial adviser client holdings and net worth | Client portfolio record under financial-data policy | R |
| B10 | Nonpublic deal, acquisition or valuation material | Restricted transaction/data-room classification | R/S |

The [real-estate wire-fraud discussion](https://www.reddit.com/r/RealEstate/comments/1nfgh42/realtor_wire_fraud_alert_theyre_editing_our_emails/) motivates coverage of email and document previews, not just bank forms. A street address or public property listing alone is not a reason to suppress a property workflow.

### 12. Retail, travel and logistics — fulfillment / dispatch / hospitality / field service

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| G01 | Customer delivery address/contact block | Shipping/order schema with personal-data field mapping | M/R |
| G02 | Delivery signature or identifying delivery photo | Proof-of-delivery pane identified by dispatch integration | M/R |
| G03 | Driver identity/licence/background-check file | Driver onboarding/compliance document class | R |
| G04 | Identifiable live worker/customer location | Location/telematics view with identity link under location policy | M/R |
| G05 | Customs/import identity documents | Customs attachment class with individual IDs | M/R |
| G06 | Hotel guest registration and identity document | Guest registration/verification form or scan preview | M/R |
| G07 | Travel booking locator plus passenger identifiers | Reservation/PNR schema + booking-reference field | M/R |
| G08 | Boarding pass or access QR/barcode | Known ticket/boarding/access document, local format decoder | M/R |
| G09 | Delivery entry code or temporary pickup credential | Delivery-instruction label + code; not ordinary order number | M |
| G10 | Redeemable gift-card/voucher number and PIN | Stored-value/voucher context + redemption credential | M |

These are proposed extensions of identity, location and access-credential rules. DHL's [notice for carriers and driving staff](https://www.dhl.com/content/dam/dhl/global/dhl-freight/documents/posted-documents/global-freight-privacy-notice-carriers-and-driving-staff-en.pdf) provides a primary operational source for driver identity and documentation handling. Ordinary shipment status, warehouse inventory and non-identifying route progress should remain useful in the recording.

### 13. Leadership, communications and overlooked surfaces — every department

| ID | Protect | Automatic trigger | Action |
| --- | --- | --- | --- |
| X01 | Nonpublic board/earnings/strategy material | Restricted board or finance workspace/document label | R/S |
| X02 | Political, religious, union or other specially sensitive personal records | Explicit protected record-field mapping; no inference from a casual mention | M/R |
| X03 | Private calendar title, attendee list and description | Private-event flag or excluded calendar + visible details pane | M/R |
| X04 | Notification previews exposing messages/codes | Notification region + source policy or credential/record detector | M/R |
| X05 | Autofill, password suggestions and clipboard-history popup | Known popup role/source + protected values or vault context | R |
| X06 | Sensitive content in app-switcher/window thumbnails | Preview of an excluded/classified window, if source mapping exists | R |
| X07 | Quick Look, file-search or attachment preview | Preview window + classified source or visible secret match | M/R |
| X08 | Secret in address bar, tab title or file name | Recognized credential/token-bearing URL/title; preserve other browser chrome | M |
| X09 | Sensitive content within remote desktop, VM or embedded remote session | Inspectable inner surface or company-excluded remote workspace | M/R/S |
| X10 | Raw sensitive content replayed in a recording or screen share | Known sensitive media/source; bounded local detection where supported | R/S |

The [EDPB's data-protection basics](https://www.edpb.europa.eu/sme/learn-the-basics/data-protection-basics_en) explains why several categories in X02 need special handling. This catalog is not a legal determination for any specific company. X04–X10 are rendering surfaces: the underlying data rules should travel with the content. There is no assumption that a browser helper can inspect native notifications, another application's thumbnails or a remote computer's page structure.

## Which rules can act automatically

| Evidence available | Proposed automatic response | Important limit |
| --- | --- | --- |
| Secure field semantics or explicit privacy annotation | Mask that field immediately, including autofill and reveal | Geometry must match the frame; never wait for the field to lose focus |
| Strong token format or credential key/value structure | Mask the matching value; extend to the full key block where necessary | A local format match does not establish that a credential is active |
| Generic number/string plus contextual label and validator | Mask the value after matching the required context | Luhn, entropy and a nearby word are fallible; evaluate unrelated-number negatives |
| Mapped patient, employee, student or customer record | Apply that organization's enabled record policy to mapped fields/panes | Requires a working adapter or explicit integration; not automatic understanding of every business app |
| Trusted confidential-document/workspace classification | Withhold the classified document/page region | Public copies and unclassified work must not be suppressed simply because they look similar |
| Unstructured prose, unknown document or uninspectable remote screen | Use known workspace policy or worker pause; report coverage limitation | No universal regex list can determine whether arbitrary prose or imagery is confidential |

Once a pack is configured, the worker should not approve every click, field or mask. The worker still gets a visible recording state, pause control and exclusions. Policies should follow the content and workspace, not just the worker's job title: an accountant may open medical evidence, and a recruiter may open bank information.

“Without an AI agent” here means deterministic policy, field metadata, format checks and local recognition, with no LLM interpreting the session. OCR may itself use an on-device machine-learning model. It can miss small, moving, handwritten, stylized or poorly contrasted content. There is no defensible promise that this catalog catches every secret on every app.

## Requirements for converting a catalog row into a shipping rule

Each rule needs these fields in a future versioned configuration. This document is not loaded by the recorder.

| Required property | Purpose |
| --- | --- |
| Stable rule ID and version | Explain behavior and roll back one rule without changing the entire capture stack |
| Detector family | Reuse field, secret, identity, record or surface detectors across departments |
| Enabled scope | Global, selected sector, or explicit company workspace; jurisdiction and language where applicable |
| Supported source | DOM, native Accessibility, local OCR, structured app adapter or local QR/barcode decoder |
| Required evidence and validator | Concrete preconditions; no generic “looks sensitive” placeholder |
| Target geometry | Exact field/span/block/pane and minimum tested edge padding |
| Conflict and fallback behavior | Higher-priority secret mask wins; narrow region fallback before display-wide hold |
| Clear/resume condition | Fresh inspected replacement frame, field removal, navigation or leaving protected surface |
| Safe reason code | Coarse explanation without the matched value, URL, title or confidential document name |
| Positive and negative fixtures | Both protected content and visually similar ordinary work |
| Platform/version coverage | Browsers, native apps, display modes and languages actually tested |
| Owner, provenance and rollback | Maintained source patterns/integrations, license check, review date and disable path |

DOM annotations and site-provided labels can add protection. They must never disable an independent credential match or company exclusion. A website must not be able to opt its password field out of protection by calling it “safe.” Locally configured exceptions should be scoped and reviewed, not global keyword allowlists.

Maintained open-source secret patterns can reduce work for C08–C18 and T01–T09. Review and pin any adopted patterns and license before integrating them. Some scanners perform active credential verification: [TruffleHog documents optional verification requests](https://github.com/trufflesecurity/trufflehog/blob/main/pkg/custom_detectors/CUSTOM_DETECTORS.md). AEVN must use only offline detection here, with verification/network access disabled. Do not send a captured key anywhere to find out whether it works. Nothing from those libraries was installed by this research task.

## Keeping the mask precise while recording

These are acceptance requirements for the expanded implementation, not a claim that every path already meets them.

1. **Protect before encoding.** Inspect each frame admitted to the video writer. Raw frames and OCR stay in transient local processing; only the redacted result enters the writer, preview, thumbnail or export. Avoid raw debug dumps, analytics and crash attachments. Do not promise that ordinary process memory alone prevents OS swap or forensic recovery.
2. **Use current field geometry.** Track DOM/native controls through input, autofill, scroll, nested scrolling, resize, zoom, animations and window movement. Bind mask metadata to the matching window/display, viewport, layout generation and capture time. Freshness in milliseconds alone cannot prove that a frame and mask agree.
3. **Reject stale results.** If the page changes during inspection, repeat inspection or cover the bounded uncertain region for that frame. Never reuse the previous monitor's mask or screenshot on a new monitor. Keep one ordered commit path to prevent delayed OCR from overwriting a newer decision.
4. **Handle all visible copies.** A secret may be present in a field, confirmation text, terminal history, toast and attachment at once. Hide each detected visible copy, including peripheral windows. Do not read the entire clipboard or disk just to inspect the screen.
5. **Clip to visible content.** Respect scrolling parents, offscreen bounds and covering windows. A browser-field mask must not paint over a safe window placed on top of it. Preserve tabs/toolbars except for a specific protected value in those areas.
6. **Keep protection through reveal.** A password field stays protected after a show-password toggle. Clearing focus is not proof that the value is gone. If an app reuses a DOM/native control for new content, re-evaluate its identity and semantics instead of retaining a stale mask indefinitely.
7. **Resume from fresh evidence.** Remove the mask when a fresh inspected frame shows the field/value gone or the classified surface closed. Do not hold a mask merely because the last page contained a password. If no safe bounded geometry exists, withhold the affected region; use a display-wide hold only when isolation fails.
8. **Explain interruptions.** Record the time, bounded region, action, coarse reason and rule version. Distinguish a detected secret from missing Accessibility access, stale helper data or inspection timeout. A held frame must be marked as held in playback/timeline so it cannot be mistaken for ongoing work. Auto-retry inspection and restore normal capture when it succeeds.

A useful reason log says “credential field masked” or “inspection temporarily unavailable.” It must not store the password, a hash of the password, raw OCR, account details, personal URL, window title or specific medical/legal topic. Hashing a low-entropy secret can still enable guessing. Detailed rule diagnostics may themselves reveal sensitive activity and need restricted local access; derived workflow events should use only a generic protected interval where necessary.

## Limits that prevent aggressive masking

- A word such as “password,” “salary,” “patient,” “bank” or “confidential” in an article or source file cannot hide the whole frame.
- Ordinary work email addresses, customer/order IDs, dates, prices, postal addresses and internal IP addresses are not universal secrets. Apply a mapped record policy or additional evidence when those values identify protected records.
- A checksum is a filter, not proof. Country/issuer formats vary, some identifiers have no checksum, and ordinary IDs can accidentally pass one. Maintain jurisdiction-specific rules instead of one global long-number regex.
- Mask a matched value or line before considering an entire panel. Large masks require an explicit surface/record policy or a logged inability to isolate the unsafe region.
- “Uninspectable” is a capability failure, not evidence that the page contains secrets. Use a bounded fallback and diagnostic. Do not turn every canvas, PDF, iframe or unknown app into a permanent global exclusion.
- Production protection should not exempt a credential merely because nearby text says “example,” “test” or “demo.” A narrow false-positive mask on a sample token is preferable to a global bypass. Documentation around it should remain readable.
- Corporate confidentiality needs company context. No generic detector can know whether a CAD drawing, unpublished roadmap, price list or free-form paragraph is public or confidential.
- A solid mask must replace pixels before encoding. CSS overlays, blur, transparent rectangles, a masked live preview or a video-player overlay are insufficient if the original pixels remain in the saved file.
- Browser and native-app coverage must be reported separately. A browser helper does not supply field structure for a scanned PDF, closed shadow tree, OS popup, remote desktop or an app without useful Accessibility data.

## What exists in the source today

This describes source behavior after adding the versioned rule library. It is not a new end-to-end certification of the installed app; rebuilding, installing and testing a live session are separate steps.

| Capability | Evidence in current source | Boundary / missing work |
| --- | --- | --- |
| Browser sensitive-field detection | [signals.js](../browser-extension/signals.js), [masking.js](../browser-extension/masking.js): secure/autocomplete fields, 27 generated field rules and explicit privacy annotations | Does not supply semantic sector-record policies for arbitrary sites |
| DOM mask movement/reveal handling | [masking.js](../browser-extension/masking.js): geometry, scrolling/clipping and retained sensitive-field identity | Broader app, layout, reuse and race-condition fixtures remain necessary |
| Native secure/labeled fields and occlusion | [NativeFieldRedaction.swift](../observer-macos/Sources/AEVNObserver/NativeFieldRedaction.swift) | Accessibility quality varies; opaque/unmatched surfaces still use fallback masks |
| Known vault exclusion | [PrivacyCapturePolicy.swift](../observer-macos/Sources/AEVNObserver/PrivacyCapturePolicy.swift): named password-manager/Keychain bundles | Finite list; not every vault, browser extension popup or personal account |
| Versioned local rule library | [rules.json](../privacy-rules/rules.json), [PrivacyRuleLibrary.swift](../observer-macos/Sources/AEVNObserver/PrivacyRuleLibrary.swift): 23 value rules, including provider key formats, labeled secrets and value validators | No issuer contacted; unlisted provider formats and unstructured confidential prose remain uncovered |
| Payment and identity validation | Same library: plausible card issuer + Luhn, selected-country IBAN length + checksum, labeled US SSN validity filter | Incomplete issuer/country/jurisdiction coverage; no claim of payment or identity compliance |
| Local OCR region masking | [SensitiveFrameRedaction.swift](../observer-macos/Sources/AEVNObserver/SensitiveFrameRedaction.swift): uses Vision character-range geometry for recognized rule matches, with a line fallback and nearby labeled values | OCR can miss a value; character boxes and adjacent-label matching need more app/layout tests |
| Redaction before video write | [ScreenRecorder.swift](../observer-macos/Sources/AEVNObserver/ScreenRecorder.swift): native/browser/OCR masks combined before append | Current coverage threshold at 45% holds the previous approved frame; threshold alone does not distinguish intended protection from detector failure |
| Local encoded-video secret check | [VideoPrivacyAudit.swift](../observer-macos/Sources/AEVNObserver/VideoPrivacyAudit.swift): now calls the same generated value-rule library | Limited by OCR and the same classifier families; not an independent guarantee that every catalog case is removed |
| Department/industry packs in this document | Candidate designs only | Require policy configuration, adapters, validators and fixtures before shipping |

## Recommended build order

1. **Make the existing narrow masks dependable.** Test scrolling, reveal/autofill, occlusion, app/monitor switches and mask clearing; improve nearby-label and number false positives. Preserve visible tabs and normal workflow content.
2. **Expand exact credentials and payment/identity validators.** Reuse maintained offline formats, validate country-specific IDs, cover multiline keys and known enrollment QR surfaces. Keep mask geometry local to the value or block.
3. **Cover overlooked render surfaces.** Notifications, clipboard/autofill popups, previews, address bars, logs and support attachments. Add explicit unsupported-surface handling for remote sessions and opaque views.
4. **Add scoped business-record integrations.** Start with the actual customer apps and record types in use. Ship HR/healthcare/customer-data packs only with supported field maps, controlled fallback and company configuration.
5. **Add company confidentiality policy.** Use trusted document labels, workspace mappings and exclusions for legal, R&D, executive and other restricted material. Keep the manual pause control available throughout.

Do not turn on all 162 cases globally. Roll out tested detector families and clearly show enabled coverage. A weak rule should be narrowed or disabled rather than protected by an ever-growing whole-screen fallback. Post-recording review remains a separate layer; it must not be used to justify saving raw sensitive pixels during this layer.

## Acceptance checks before enabling a rule

Use synthetic local fixtures, not employee data or live production credentials. Every proposed protection must have an expected mask region, a safe comparison case, and a source/version record. The executable subset has one synthetic positive fixture per value rule and separate negative fixtures; the remaining catalog cases need their own tests before activation.

| Test group | Required result |
| --- | --- |
| Typing, paste, autofill, reveal and keyboard navigation | Protected pixels absent from the first saved frame showing the value, through its final visible frame |
| Fast scroll, nested scroll, zoom and animated layout | Mask follows the protected content; safe surrounding controls remain visible |
| Modal, iframe, transformed layout and shadow content | Valid inspected geometry or bounded explained fallback; no unchecked frame |
| Native fields, menus, notifications and previews | Coverage verified individually; browser success cannot stand in for native coverage |
| Two displays, different scaling, Spaces and overlapping windows | Mask applies to the correct current content and display; safe occluders are preserved |
| Field removal, page navigation and reused control | Mask clears when fresh evidence confirms the protected value/surface is gone |
| Long keys, wrapped values, PDFs/images and small text | Visible secret span/block is fully replaced; unsupported cases are recorded as such |
| Innocent documents, numbers, code and common labels | No whole-screen mask; measure any unnecessary region masking |
| Worker exclusion and company-classified record | Protected region withheld automatically, without per-action approval |
| Slow OCR, helper disconnect, permission loss and restart | Bounded safe fallback, visible reason and recovery; no silent raw recording |
| Output video, thumbnail, preview, logs and cache | No unredacted candidate value escapes into these outputs |
| Rule update, policy change and rollback | Version recorded; stale masks/results cannot override newer policy |

Report separate results for each supported app and detector family: sensitive-frame misses, unnecessary masked area on safe frames, full-frame hold time, mask-clear delay, processing latency and capture gaps. A high overall accuracy score can hide a complete failure on one secret type. Require zero known leaks in the supported acceptance fixtures before release, while stating that passing fixtures is not proof of perfect real-world detection.

The release decision should include a readable recording of ordinary work, not only detector assertions. This specifically guards against the prior failure where protection technically fired but most of the resulting recording was unusable.
