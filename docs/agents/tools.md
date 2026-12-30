# When a tool is missing

Check only the tools the current step needs, for example with `command -v gh`.

| Tool | Status | If missing |
| --- | --- | --- |
| Git | Mandatory | Ask to install it. |
| Node 26, npm and installed dependencies | Mandatory to change or test code | Ask to install Node from [nodejs.org](https://nodejs.org), then run `npm ci` for dependencies. |
| Docker | Mandatory only when changing a Dockerfile, `.dockerignore` or `docker-compose.yml` | Ask to install it. CI does not build the images. |
| Playwright browsers | Optional | Skip local browser checks. The `browser` CI job covers them. |
| `gh` | Optional | Use the GitHub UI or the [public API](#github-without-gh). |

1. Ask once for a mandatory tool. Give its name, install command and reason. Install only after a yes. If declined, finish what you can and mark the change as unverified.
2. Skip an optional tool only when a required CI job runs the same check. Record it as "not run locally, covered by CI job `browser`".
3. CI runs on pull requests and pushes to `development` and `main`. Only PRs targeting `development` run `browser`. Confirm the job passed on the latest commit before calling the work done.
4. If CI fails a check you skipped, its tool becomes mandatory. Ask to install it instead of guessing through repeated pushes.

CI does not cover physical audio, touch, screen readers or the audio benchmark. Report those as manual checks. A passing job proves only what its tests assert. If no test covers a criterion, such as a visible focus ring, report it as not verified and say how to check it by hand.

## GitHub without `gh`

Public issues, PRs and CI results need no login. Read only the fields you need. `pulls/<number>` gives the full SHA for the CI query.

```sh
curl -s https://api.github.com/repos/reskimulud/clickcue/issues/13
curl -s https://api.github.com/repos/reskimulud/clickcue/issues/13/comments
curl -s https://api.github.com/repos/reskimulud/clickcue/issues/13/dependencies/blocked_by
curl -s https://api.github.com/repos/reskimulud/clickcue/pulls/<number>
curl -s "https://api.github.com/repos/reskimulud/clickcue/actions/runs?head_sha=<full-sha>"
curl -s https://api.github.com/repos/reskimulud/clickcue/actions/runs/<run-id>/jobs
curl -s https://api.github.com/repos/reskimulud/clickcue/check-runs/<job-id>/annotations
```

Anonymous access allows 60 requests per hour and no job logs. Ask the contributor for the failing part of a log. To open an issue or PR, prepare the title and body for them to submit. Never ask for a token in the conversation.
