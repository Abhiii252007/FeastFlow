# FeastFlow

[Open FeastFlow](https://feastflow.amplify.app) to plan a winter dinner. Guests claim dishes and offer backup servings. The banner shows which courses still need food. Hosts can copy an invitation or a request for the exact shortage.

## Build and test

From this directory with Node.js 22.12+ and npm, run

```sh
npm ci
npm test
npm run build
```

Tests use pure rules and an in-memory conditional store. The build checks TypeScript and produces `backend/dist/handler.js` and `frontend/dist/`. Rebuild before running SAM after backend changes.

## Run locally with Java and Node

Use Java 17+, AWS CLI v2, curl and tar. Run `npm.cmd ci` once. Open three PowerShell terminals in the FeastFlow folder, then run one command in each, in order.

1. `npm.cmd run dev:db` downloads and verifies DynamoDB Local on first use. Wait for **Gatherings ready** on port 8000.
2. `npm.cmd run dev:api` serves the three API routes on 127.0.0.1:3000 using the Lambda handler.
3. `npm.cmd run dev` starts Vite at http://127.0.0.1:5173. Leave the origin in `frontend/src/api.json` empty for the local proxy.

The local processes use dummy AWS credentials. No cloud login, SAM or Docker is needed. Use separate browser profiles (normal and private) to keep identities separate. Follow the sample gathering below.

Run `npm.cmd run test:http` in another terminal while all three are running. This checks competing claims and recovery over HTTP via Vite. A separate loopback listener simulates three conditional failures for the 503 check. For a sample invitation, run `npm.cmd run seed:demo`.

Stop the processes with Ctrl+C. Stopping the database discards all local gatherings.

## Architecture and deployment

Amplify Gen 3 serves the React frontend. The browser sends board reads and actions to API Gateway in Mumbai (`ap-south-1`). Lambda applies the rules and saves each gathering in DynamoDB with a version condition. AWS SAM defines the backend resources deployed in the `feastflow` CloudFormation stack.

```mermaid
flowchart LR
  A[Amplify Hosting] -->|Serves React app| B[Host and guest browsers]
  B -->|Actions and board refresh| C[API Gateway HTTP API]
  C --> D[Lambda handler]
  D <-->|Apply action and derive board| E[Pure TypeScript rules]
  D <-->|Read and conditional write| F[(DynamoDB)]
```

The hosted build uses the stack's `ApiUrl` as the API origin. Keep secrets out of the frontend and repository.

## Sample gathering and verification

Create “Christmas dinner” for 12 at 7 PM on December 25 at Rose Terrace. Set mains to 12 and all other targets to zero. Use separate browser profiles for each fictional participant.

| Participant | Action | Expected mains |
| --- | --- | --- |
| Ravi, host | Claim 4 Pulao | 4 of 12 |
| Asha and Dev | Race to claim 8 Veg biryani each | 12 of 12, one winner |
| Winner | Leave the event | 4 of 12 |
| Noor | Offer 8 backup servings | Still 4 of 12 |
| Noor | Accept 5 extra servings of Dal makhani | 9 of 12, 3 short |

## Hosted verification

On 20 December 2026, clean Chrome contexts tested Amplify deployment `5x1kz7ardz` at 390px and 1440px with fictional TEST gatherings. Both widths passed creation, venue editing, joining, invitation copying, claim and release, leaving, backup management and all three over-target confirmations. Neither layout scrolled horizontally.

| Release check | Live result | Evidence |
| --- | --- | --- |
| Same dish, simultaneous claims | PASS | One 200 and one 409. Both guests saw the same owner after reload. |
| Different dishes, simultaneous claims | PASS | Both 200. Both dishes persisted. |
| Withdrawal | PASS | Mains fell from 12/12 to 4/12. The departing guest's offer disappeared. |
| Backup acceptance | PASS | Offering 8 left totals unchanged. Accepting 5 yielded 9/12 with 3 available. |
| No backups | PASS | The purchase suggestion kept the 3-serving gap visible despite extra dessert. |
| Release another guest's dish | PASS | 403. The claim remained. |
| Host leaves | PASS | 403. No host leave button. |
| Wrong backup category | PASS | 400. Capacity stayed at 8. |
| Three consecutive version conflicts | NOT VERIFIED | Live joins succeeded without exhausting retries. |
| Public board | PASS | No session tokens, token hashes or credentials in the response. |
| Copy gap message | PASS | Clipboard contained the 8-serving mains shortage and hosted invitation. |

All 16 unit tests and the local HTTP suite passed. Three injected local conflicts produced 503 with unchanged state. A separate browser-injected 503 verified automatic refresh against the live API. Neither injection proves that AWS returned 503.

## Implementation notes

- `backend/src/rules` holds deterministic changes and board calculations. Only `backend/src/handler.ts` talks to AWS. Each update conditionally replaces one versioned record. A conflict triggers a fresh read and revalidation, up to three save attempts.
- Invite links grant board access. Keep them private. Create and join issue a device-local bearer credential. The database stores its hash. Losing browser storage loses access to that identity. Counts reflect promised servings.

## Credits and licences

FeastFlow team — Abhi, Samarth and Samaksh. AI development tools used — OpenAI Codex and Anthropic Claude.

Direct dependencies under MIT include React, React DOM, Vite, esbuild, tsx and the type packages. TypeScript and the AWS SDK for JavaScript packages use Apache-2.0. See [package-lock.json](package-lock.json) for dependency versions and licence identifiers. Third-party packages retain their own licences.
