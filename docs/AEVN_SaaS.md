# AEVN | The workflow map for AI

**Product brief · 28 December 2026 · Proposed product**

A team records how it handles real work once, checks the result and makes that knowledge available to whichever AI assistant it approves. The company keeps the map when it changes models.

## The information missing from company records

A recruiter moves an interview twice. The calendar shows new dates. The recruiting system says “pending.” Neither explains why she held off sending a confirmation. A colleague needs to know whose reply counts, what to do when the two records disagree and when to escalate.

That unwritten judgment is the first thing to capture. Start with operations leads whose teams repeatedly lose time resolving the same exceptions across several tools.

## How the product would work

| Step | What the employee or manager sees |
|---|---|
| 1. Explain a real case | An adaptive interview asks what came in, what happened, why the employee chose that approach and what would have changed the decision. |
| 2. Show the work | Employees can opt into recording a selected window, pause, exclude sensitive material and review what is kept. An interview-only path remains available. |
| 3. Compare evidence | Approved records from calendars, chat and business software help reconstruct the sequence. When sources disagree, the app asks the owner to resolve the conflict. |
| 4. Validate the map | Expand a team into roles, workflows, steps, decisions and exceptions. Follow links across departments. Each rule shows its source, owner, review date and approval status. Gaps stay visible. |
| 5. Reuse and revise | A colleague or authorized assistant asks a question. The app returns relevant approved guidance. New evidence suggests edits for the owner to review, with history and rollback. |

**Example answer from the map**  
“Both parties must confirm the same time before you change the interview status. The client agreed, but the candidate hasn’t replied. Rachel owns the follow-up.” The employee can inspect the supporting rule and correct it if policy has changed.

## What makes it worth testing

**Private by default.** Design the local edition to process recordings, transcripts and retrieval inside the customer’s environment. Keep raw recordings out of cloud requests. Let the customer set retention and deletion rules. Hosted processing is a separate deployment choice.

**Selective sharing.** A gateway checks the requesting user, purpose and permissions before sharing the smallest relevant excerpt. For a scheduling question, share the confirmation rule and necessary status, excluding salary, unrelated messages and raw footage. Show what would leave the company and block ambiguous requests. Start with read-only access. Isolate any later agent execution and require approval for consequential changes.

**Portable knowledge.** Offer a downloadable map plus a standard connector such as MCP so different assistants can query the same approved rules. Keep company facts in each customer’s own records. Start with an existing open-weight model. Test a Qwen fine-tune only if it improves extraction of decisions and exceptions on unseen cases. Require separate permission for training use.

## Why keep paying?

A one-time map may be enough for a stable team. Recurring value depends on how often people consult it, correct outdated rules, onboard colleagues or reuse it across assistants. Test whether a manager returns to approve an update and a second employee uses it without prompting.

**Possible editions** · Free self-hosted mapping and export, a managed subscription for ongoing updates and collaboration, and private enterprise deployment with access controls and support. Packaging and prices remain open.

## First release

Build one interview, an editable decision map, source references and a permission-limited answer to one question. Test with a real team before investing in continuous capture or model training. Compare the result with a shared document on accuracy, time to answer and effort to maintain. If a document works just as well, investigate where the map would earn its keep.
