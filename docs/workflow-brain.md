# Workflow brain: first executable stage

AEVN should understand the existing business before deciding what to build for it. The first stage accepts a bounded evidence packet (recording observations, app events, connected-system records, or attributed employee answers), reconstructs only supported workflow steps, identifies uncertainty, and asks the people who can resolve it. It does not generate an automation proposal from an incomplete map.

The executable pilot is `scripts/workflow-brain-benchmark.mjs`. It uses one fixed prompt and response schema for every model. Each step has observation IDs and an observed/inferred label; each unknown and question cites the observations exposing it. It runs model calls in a temporary directory so `gold.json` and the full synthetic company maps are not present in the candidate's working directory. The case inputs and hidden answers are under `test-artifacts/brain-evals/`.

The first three cases deliberately hide a physical dispatch handoff, an HVAC supplier/approval trail, and a return inspection/early-refund decision. Their purpose is to test whether the brain asks for unseen work and decision rules, not whether it guesses the synthetic truth. The report distinguishes structural validation from human adjudication.

Next implementation gates:

1. Convert real recordings into short, timestamped observations with links back to retained source clips. Preserve the distinction between screen-observed action, spoken explanation, connected-system record, and model inference.
2. Merge evidence from multiple employees and days into a company-level map. Keep disagreements and unknowns visible; ask employee or founder questions where the map cannot yet explain a handoff, decision, physical step, or outcome.
3. Feed attributed answers back in and check that the map changes correctly. Ask the employee to confirm the consequential steps and keep the raw excerpt until review is resolved.
4. Only after the map is understandable and reviewed, generate candidate opportunities. Consider repetitive human work and preventable delays as well as dark data; use open-ended questions rather than a closed list of gap categories. Require each proposed opportunity to cite a confirmed workflow and state its remaining uncertainty.

This pilot is not production ingestion and has no autonomous outreach. Its JSON files are model drafts and its Markdown comparison is a review artifact. A real rollout must add privacy filtering before remote analysis and test the same loop against real, independently reviewed evidence.
