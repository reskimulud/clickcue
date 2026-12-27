## Issue and scope

<!-- Use Closes #123 for a complete fix targeting main or Refs #123 for partial work.
     Reference a parent separately. If proceeding without an issue, briefly explain why.
     For fork PRs, reference the upstream issue. Keep private reports private. -->

## Summary

<!-- What problem does this solve? List the acceptance criteria covered and any remaining work.
     State what was deliberately left out and why. -->

## Changes

<!-- Summarize the complete branch diff, important choices and trade-offs. Include migration or rollback notes when relevant. -->

## Verification

<!-- Replace each row with an actual result, or give a reason for skipping it.
     Write Pending for a check that has not run yet, also in a draft. Never describe a result you did not see.
     For a check covered only by CI, name the job and its result on the latest commit.
     Include relevant regression cases, browser/device scope and sanitized screenshots for UI changes. -->

| Check | Result and evidence |
| --- | --- |
| `npm run check` | |
| `npm run test:coverage` | |
| `npm run build` | |
| Playwright and manual checks | |

## Review checklist

<!-- Mark applicable checks only. Explain any exceptions in the notes. -->

- [ ] The issue reference and description match this branch and its current scope.
- [ ] New behavior has regression coverage or explicit manual verification.
- [ ] UI changes cover English and Indonesian, keyboard, touch and relevant viewports.
- [ ] Audio and storage changes preserve local references, offline use and `.mcue` compatibility.
- [ ] No credentials, private project data or personal recordings appear in the diff or attachments.
- [ ] Affected docs, environment examples and agent guidance are up to date.

## Notes for reviewers

<!-- Flag risks, remaining blockers, decisions and anything that could not be tested. -->
