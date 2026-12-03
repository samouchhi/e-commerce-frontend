# GitHub Issues

Issues and specs live in `samouchhi/e-commerce-frontend`. Use `gh` from this checkout. Before creating an issue, check the target with `gh repo view --json nameWithOwner`.

- Publish a ticket with `gh issue create --title "..." --body-file <file>`.
- Read a ticket with `gh issue view <number> --comments`. Find open tickets with `gh issue list --state open`.
- Apply triage labels with `gh issue edit <number> --add-label <label>`.
- Link child tickets with GitHub sub-issues and record blockers with issue dependencies. When unavailable, record `Part of #<parent>` or `Blocked by: #<number>` in the child issue.
- When resolving a ticket, post the outcome with `gh issue comment` before running `gh issue close`.

PRs as a request surface: no.
