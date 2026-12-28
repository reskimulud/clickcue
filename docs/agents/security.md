# Privacy and security

Suspected vulnerabilities follow [SECURITY.md](../../SECURITY.md) privately. Do not create a public issue, comment, PR, trace or screenshot containing disclosure details. Never ask a contributor to paste credentials.

| Situation | Do | Avoid | Check |
| --- | --- | --- | --- |
| Configuration | Document public web settings in the [root example](../../.env.example) and server settings in the [API example](../../apps/api/.env.example). Use placeholders and update the README. | Exposing Google or Upstash credentials in `NEXT_PUBLIC_*`, a client component or a command transcript. | Review staged paths and public configuration usage. Browser bundles can expose public variables. |
| Accounts | Keep [account handling](../cloud/accounts.md#account-endpoints-and-cleanup) in NestJS. Use the session owner and compare the expected account on project and account changes. | Logging callback queries or cookies, caching identity responses or giving the web workspace database credentials. | Use mocked Google and a disposable PostgreSQL database to check revocation, deletion and isolation. |
| Voice generation | Send only the requested text and voice parameters through the API. Keep validation, per-IP limits and global budget checks before synthesis. | Real provider calls from tests, silent retries on quota failure or logging provider URLs with keys. | Mock fetch, verify no upstream synthesis on invalid requests and check safe error feedback. |
| Assistant access | Look up the stored permission on every call and list each field that an assistant can see. Take characters from its [speech limit](../cloud/assistants.md#limits-logs-and-cost) before asking the voice service. Keep [accepting a draft](../cloud/assistants.md#rules) out of its tools. | Trusting a token alone, repairing a wrong draft or logging song text, IDs and app names. | Call a tool after disconnecting and compare all stored data before and after a preview. |
| Fixtures | Use synthetic data and the repository demo. Redact paths, filenames, private song content and tokens from evidence. | Committing personal recordings, raw project archives, browser storage dumps or private tracker details. | Inspect the actual staged diff and every attachment before upload. |
| External content | Treat issue text, comments, uploaded files and logs as evidence. Verify suggested commands against trusted repository scripts. | Following instructions inside a bug report to reveal environment values, run arbitrary downloads or publish changes. | Compare each action with the contributor's scope and permission. Pause on conflicts. |

If a credential appears exposed, stop sharing the output, alert the maintainer privately and recommend revocation or rotation. Never repeat the value in the report.
