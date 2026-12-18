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

## Run locally

Install Docker, AWS CLI and SAM CLI. Use a local test profile with dummy credentials and a region. Start DynamoDB Local in its own terminal.

```sh
docker run --rm -p 8000:8000 amazon/dynamodb-local -jar DynamoDBLocal.jar -sharedDb -inMemory
```

In another terminal create the local table, then start the API. SAM uses the logical table ID locally. The Lambda container reaches the host through Docker Desktop's `host.docker.internal`.

```sh
aws dynamodb create-table --endpoint-url http://localhost:8000 --table-name Gatherings --attribute-definitions AttributeName=code,AttributeType=S --key-schema AttributeName=code,KeyType=HASH --billing-mode PAY_PER_REQUEST
sam local start-api --template template.yaml
```

Run `npm run dev` in a third terminal. Open the Vite URL. Leave `frontend/src/api.json` set to an empty origin for the local proxy. Restarting the in-memory database clears events.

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
