# GitHub Issues

Track specs and implementation tickets in GitHub Issues for `ruanrunxue/codemdr`. Use the authenticated GitHub connector for supported operations. The commands below use an authenticated `gh` CLI. Use the GitHub web interface for operations unavailable through the current connection.

## Conventions

- **Create an issue** with `gh issue create --title "..." --body-file <file>`. Put the issue body in the file with its original line breaks.
- **Read an issue** with `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues** with `gh issue list --json number,title,body,labels,comments` and the appropriate `--label` and `--state` filters.
- **Link a sub-issue** with `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>`. Get the child's numeric database ID with `gh api repos/<owner>/<repo>/issues/<child> --jq .id`. When sub-issues are unavailable, put `Part of #<parent>` at the top of the child body.
- **Record blocking dependencies** using GitHub's native issue dependencies. Use `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, with the blocker's numeric database ID from `gh api repos/<owner>/<repo>/issues/<blocker> --jq .id`. When native dependencies are unavailable, put `Blocked by: #<n>, #<n>` at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers** with `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by`. Zero means the ticket is unblocked.
- **Comment on an issue** with `gh issue comment <number> --body-file <file>`.
- **Apply or remove labels** with `gh issue edit <number> --add-label "..."` or `gh issue edit <number> --remove-label "..."`.
- **Close an issue** by posting the explanation with `gh issue comment <number> --body-file <file>`, then running `gh issue close <number>`.

File issues in `ruanrunxue/codemdr`. Confirm the destination with `gh repo view --json nameWithOwner` before the first CLI write. Use `--repo ruanrunxue/codemdr` when the inferred destination differs.

## Pull requests as a triage surface

**PRs as a request surface: no.** _The `triage` skill reads this flag. Set it to `yes` if external PRs enter the triage queue._

When the flag is set to `yes`, use the same labels and states for PRs and issues.

- **Read a PR** with `gh pr view <number>`, `gh pr view <number> --comments`, and `gh pr diff <number>`.
- **List external PRs for triage** with `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment, label, or close** with `gh pr comment`, `gh pr edit --add-label` or `--remove-label`, and `gh pr close`.

GitHub shares one number space across issues and PRs. Resolve a bare `#42` with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create an issue in `ruanrunxue/codemdr`.

## When a skill says "fetch the relevant ticket"

Use **Read an issue** above.

## Wayfinding operations

Use one parent issue for the `/wayfinder` map and one child issue per ticket.

- **Create the map** as an issue labelled `wayfinder:map` with Notes, Decisions-so-far, and Fog sections.
- **Link child tickets** using **Link a sub-issue** above. Apply `wayfinder:<type>` using the ticket's type (`research`, `prototype`, `grilling`, or `task`). When sub-issues are unavailable, maintain a task list in the map issue.
- **Find the next ticket** by taking the first open, unassigned child with zero open blockers in map order. Fetch sub-issues with `gh api --paginate repos/{owner}/{repo}/issues/<map>/sub_issues`. When the map uses a task list, read each child referenced there and check its `Blocked by` line.
- **Claim the ticket** with `gh issue edit <n> --add-assignee @me` as the first write.
- **Resolve the ticket** by commenting with the answer, closing it, and linking the supporting gist from the map's Decisions-so-far section.
