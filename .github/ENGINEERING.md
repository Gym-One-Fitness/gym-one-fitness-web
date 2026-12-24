# Engineering handoff

Use the [delivery workflow](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/docs/git-workflow.md) and the applicable repository instructions. One issue, one branch, one PR to dev. Never push directly to dev, test or main.

- Claim an open milestone issue, record its audit ID as a public cross-reference in the body and post a start update. Keep prompts, register details and sensitive material out of this public repository. Use a dedicated worktree if another agent is busy here.
- Start from origin/dev. Use feature, fix, refactor, docs, testing, chore or authorised hotfix followed by a slash, issue number, hyphen and short description.
- Use AI-Audit and AI-Agent trailers. Record progress, blockers, actual tests and PR links in the issue. Keep the issue open through release validation.
- Open a draft PR with the supplied template. Run the repository checks (`node --test .github/scripts/check-pr.test.mjs` while this repository remains a planning scaffold). Hand off the exact head to a fresh independent reviewer permitted by the [review authority](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/docs/review-authority.md): GPT-6.3 Astra, Kimi K3.1 Pro, an approved OpenCode model or a model the owner nominates for this PR or issue. Record the actual provider and model. Self-review does not count; documentation-only changes may record `Review: Not required (documentation-only)`.
- To enable the local pre-push guard, inspect .githooks/pre-push and install a copy in the active Git hooks directory. Preserve any existing hook. Local hooks and CI do not replace server protection.

The optional Engineering evidence workflow checks pull request metadata only. It is not a required status check, an independent review gate or a merge approval. It can pass on a draft, and editing or withdrawing a linked comment does not retrigger it. Verify the current review comment and branch protection separately before merging. Follow the [release manifest policy](https://github.com/Gym-One-Fitness/gym-one-fitness-docs/blob/main/docs/release-manifests.md) for any promotion; web has no production release history yet.
