# FeastFlow

A winter potluck board for up to 20 friends. Each guest claims dishes, and the host can see missing servings by course and copy a request for help. See the [v2 PRD](docs/FeastFlow-PRD-v2.md) for the API, release checks and demo.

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

Run `npm.cmd run test:http` in another terminal while all three are running. This checks competing claims and recovery over HTTP via Vite. A separate loopback listener simulates three conditional failures for the 503 check. Copy text is verified from the returned board. Check the clipboard button manually in the host browser.

Stop the processes with Ctrl+C. Stopping the database discards all local gatherings.

## Architecture and deployment

```mermaid
flowchart LR
  A[Amplify Hosting] -->|Serves React app| B[Host and guest browsers]
  B -->|Actions and board refresh| C[API Gateway HTTP API]
  C --> D[Lambda handler]
  D <-->|Apply action and derive board| E[Pure TypeScript rules]
  D <-->|Read and conditional write| F[(DynamoDB)]
  D -->|Conflict logs| G[CloudWatch]
```

Follow the [deployment and smoke test guide](docs/Deployment.md) for SAM and Amplify. Keep secrets out of the frontend and repository.

## Sample gathering and verification

Create “Christmas dinner” for 12 at 7 PM on December 25. Set mains to 12 and all other targets to zero. Use separate browser profiles for each fictional participant.

| Participant | Action | Expected mains |
| --- | --- | --- |
| Ravi, host | Claim 4 Pulao | 4 of 12 |
| Asha and Dev | Race to claim 8 Veg biryani each | 12 of 12, one winner |
| Winner | Leave the event | 4 of 12 |
| Noor | Offer 8 backup servings | Still 4 of 12 |
| Noor | Accept 5 extra servings of Dal makhani | 9 of 12, 3 short |

The unit suite, production build and HTTP collision check against DynamoDB Local passed. Repeat the [release checks](docs/FeastFlow-PRD-v2.md#release-checks) after deployment. See the [writeup draft](docs/Writeup.md) and [demo script](docs/Demo.md).

## Implementation notes

- `backend/src/rules` holds deterministic changes and board calculations. Only `backend/src/handler.ts` talks to AWS. Each update conditionally replaces one versioned record. A conflict triggers a fresh read and revalidation, up to three save attempts.
- Invite links grant board access. Keep them private. Create and join issue a device-local bearer credential. The database stores its hash. Losing browser storage loses access to that identity. Counts reflect promised servings.

## Credits and licences

FeastFlow team — Abhi, Samarth and Samaksh. AI development tools used — OpenAI Codex and Anthropic Claude.

Direct dependencies under MIT include React, React DOM, Vite, esbuild, tsx and the type packages. TypeScript and the AWS SDK for JavaScript packages use Apache-2.0. See [package-lock.json](package-lock.json) for dependency versions and licence identifiers. Third-party packages retain their own licences.
