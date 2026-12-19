# FeastFlow | Product requirements

Winter Hacks 2026 · December 18 · v2 · Implementation starting

This version keeps the v1 idea and adds a winter dish list, a copy-message helper, a precise backup rule, an API contract, a code structure and a demo script. The change log at the end lists every difference from v1.

## Product goal

Help friends organizing a winter or festive potluck (Lohri, Sankranti, Christmas, New Year) answer two questions at a glance. Do we have enough of each course? If someone cancels, what still needs covering?

A unique menu can still leave eight guests without a main. FeastFlow counts promised servings by course, keeps the guard against two people bringing the same dish, and shows the host exactly where the gap is. The product succeeds when the host can spot a gap, get a volunteer to cover it and see the updated commitment.

## Users and scope

- **Host** creates one gathering, sets expectations and shares a private invitation. The host is also a guest and may claim dishes. The host cannot leave the event.
- **Guest** joins by display name, chooses a dish, commits servings and can withdraw their own contribution.
- **Backup** is a guest who volunteers in advance for one category and states how many extra servings they can cover. Volunteering alone never counts toward the menu.

Design for small, trusted groups of up to 20 people using phones. A serving means one person’s portion of that category, as agreed by the group. All counts represent promises, not verified attendance or food delivery.

### Fixed dish list

One category per dish, a stable dish ID, and one owner per dish per event. A guest may bring more than one dish. The list is a proposal and can be edited before the build starts. Dishes are labelled by name only; dietary suitability is not checked.

| Category | Dishes (ID prefix `starter-`, `main-`, `dessert-`, `drink-`) |
| --- | --- |
| Starters | Gobhi pakora, Palak pakora, Hara bhara kebab, Corn soup |
| Mains | Veg biryani, Pulao, Sarson ka saag with makki roti, Undhiyu, Dal makhani, Rajma chawal |
| Desserts | Gajar halwa, Til ladoo, Moong dal halwa, Kheer |
| Drinks | Masala chai, Hot chocolate, Kesar haldi doodh, Kahwa |

## Required experience

| Screen | What the user can do | Acceptance condition |
| --- | --- | --- |
| Create gathering | Enter title, meal time, venue (required string, 1–80 characters), headcount and serving targets for starters, mains, desserts and drinks. Share an invite message with the date, time, venue and link. | Each target defaults to headcount and can be changed independently, including zero. Only the host can change settings. A blank venue is invalid on create and edit. |
| Join and view menu | Join by name, see category totals, dish owners and outstanding gaps. | The board shows text such as “Mains 4 of 12 · 8 short” without relying on colour. |
| Claim a dish | Choose an open dish and a positive whole number of servings. | After a successful save, the owner and totals update. A competing claim gets a clear explanation and refreshed alternatives. |
| Offer backup | Select one category and the maximum extra servings available. Revoke the offer if plans change. | The host sees willing backups. No pledged total changes. |
| Withdraw and recover | Release a dish or leave the event. View the gap and let a volunteer accept a replacement. | Leaving removes all of that guest’s claims and backup offer. A released dish becomes available again. Only a saved replacement changes coverage. |
| Copy gap message | The host taps one button to copy a ready message for the group chat. | The text names the category and exact shortage, for example “Mains are 8 servings short (4 of 12). Can anyone cover?”, plus the invite link. The app never sends it. |

## Decision rules

1. **Counting.** For each category, add active claims. Missing servings equal the target minus the total, floored at zero. Show surplus separately. Extra desserts cannot offset missing mains.
2. **Suggestions.** Suggest available backups for the affected category only. Show declared capacity and prefer someone able to cover the full gap; otherwise list partial options, largest capacity first. Skip anyone with zero capacity left. Never assign automatically. The host contacts volunteers in the existing group chat, using the copy-message button if helpful.
3. **Accepting a backup.** Acceptance is its own explicit action from the recovery view, separate from an ordinary claim. The volunteer chooses an open dish in the offered category or raises one of their own commitments in that category. It must be in the category they offered. Remaining capacity drops by the extra servings accepted, and the offer closes at zero. Ordinary claims never change backup capacity. Refresh suggestions after each change.
4. **No volunteers.** If nobody is available, show the exact shortage and suggest arranging a purchase. Never mark a suggested purchase as covered.
5. **All covered.** The board can say “All targets covered” only when every category meets its target. Show shortages immediately after a withdrawal, including after a previously complete menu.
6. **Failed saves.** A failed save leaves the board visibly unconfirmed. Refresh from the server before retrying. Display names do not establish ownership.
7. **Leaving.** A guest who leaves loses all claims and any backup offer. The host cannot leave.

## Architecture and tech stack

| Layer | Choice | Job in FeastFlow |
| --- | --- | --- |
| Frontend | React, TypeScript and Vite on **AWS Amplify** | Mobile-first board, refreshed every few seconds while open |
| API | **API Gateway** HTTP API | Three routes (see the API contract) |
| Logic | **Lambda** on Node.js | Loads the record, applies the rules, saves with a version check |
| Data | **DynamoDB** | One versioned record per gathering. Totals are derived from active claims, with no separate counters |
| Infrastructure | **SAM CLI** | One `template.yaml` defines the table, function and API. `sam deploy` publishes it, and `sam local` is the fallback |
| Logs | **CloudWatch** (automatic) | Shows the refused claim in the demo |

Not used on purpose: Cognito (own tokens keep scope small), EventBridge and SNS (no automatic messaging) and any AI feature.

**Where AWS does the real work.** A DynamoDB conditional write is what guarantees one owner per dish when two people claim at once. The demo must show it.

### Data model

One DynamoDB item per gathering. The partition key is the invite code. The item holds `version`, `settings` (title, meal time, venue, headcount, targets), `members` (ID, display name, role, token hash), `claims` (dish ID, member ID, servings), `backups` (member ID, category, remaining capacity) and an optional `expiresAt` for automatic cleanup. A group of 20 stays far below the item size limit.

### Code structure

- `backend/src/rules/` holds pure functions with no AWS imports: `applyAction(state, action)` returns a new state or an error, and `deriveBoard(state)` returns totals, shortages, surplus and suggestions.
- `backend/src/handler.ts` is the only file that touches AWS. It loads the record, calls `applyAction`, then saves with the version condition.
- `backend/test/` runs the release checks as unit tests, with no AWS needed.
- `frontend/` is the React app. `template.yaml` is at the repo root.

### API contract

| Route | Purpose |
| --- | --- |
| `POST /events` | Host creates a gathering. Returns the invite code and the host’s session credential. |
| `GET /events/{code}` | Returns the derived board. Never includes token hashes. |
| `POST /events/{code}/actions` | One endpoint for every change. Body: `{ type, expectedVersion?, ...fields }`. |

Action types: `join`, `claim`, `release`, `leave`, `offerBackup`, `revokeBackup`, `acceptBackup`, `updateSettings`. Responses: 200 with the fresh board; 400 invalid input; 401 missing or bad credential; 403 not allowed (for example removing another guest’s dish); 409 dish taken or state changed, with the fresh board; 503 busy, retry.

### Concurrency

Each save uses `ConditionExpression: version = :expected` and sets `version = :expected + 1`. If the condition fails, the Lambda reloads the record and checks the request again, up to three attempts. If the dish is now taken, return 409 with a clear message. If the change is unrelated to the conflict, apply it. If all three attempts fail, return 503 and the client refreshes before retrying. There is no live socket infrastructure.

### Security

A private invite link joins people. Each participant, including the host, gets a random session credential at join time, kept on their device and sent in the `Authorization` header. Store only a SHA-256 hash of each credential. Only the host can change settings. Guests can change only their own commitments. The Lambda role gets read and write access to this one table and nothing else. The only environment variable is the table name, so no secrets belong in the repo. Use fictional names in the demo. This approach assumes a trusted group and offers no account recovery across devices.

## Release checks

The first six are from v1. Each runs first as a unit test on the rules module, then once against the hosted build.

| Test | Expected result |
| --- | --- |
| Two browsers claim the same biryani at once | Exactly one owner and one contribution after both browsers reload. |
| Two guests claim different dishes simultaneously | Neither accepted claim disappears. A conflicting save is retried. |
| 12 mains promised, including 8 biryani and 4 pulao. Biryani owner leaves. | Board changes to 4/12 with 8 missing. Former owner is absent from suggestions. |
| A backup capable of 8 servings appears | Still 4/12 until that person accepts. A 5-serving replacement yields 9/12 with 3 missing. |
| No backups remain | The shortage stays visible. Extra desserts and unaccepted offers do not close it. |
| Another guest tries to remove an owner’s dish | Server rejects the request. The owner’s contribution remains intact. |
| The host tries to leave | Rejected with a clear message. |
| A backup tries to accept a dish outside the category they offered | Rejected. Capacity is unchanged. |
| Three version conflicts in a row | 503 busy response. The client refreshes and the board is unchanged. |
| Anyone fetches the board | No token hashes or credentials appear in the response. |
| Host taps copy on a 4/12 mains board | Copied text states 8 short and includes the invite link. |

## Delivery order and limits

The build window closes at the end of Sunday, December 20. Submit early on Sunday and never wait for midnight.

| When | Do this |
| --- | --- |
| Fri, Dec 18 (today) | Create the repo. Write the rules module and its unit tests. Write `template.yaml` and deploy. Run the two-browser collision test against the real backend. |
| Sat, Dec 19 | Connect creation, invitations, joining and the mobile menu. Add withdrawal, backup offers, explicit acceptance and the copy-message button. Run all release checks against the hosted build. |
| Sun, Dec 20 | Freeze features by noon. Record and upload the demo, finish the writeup, clean the repo, test every link signed out and submit in the evening. |

**Split of work.** One person owns the frontend and the other owns the rules module and the AWS backend, agreeing on the API contract above before writing code. Integrate early on Saturday, before adding anything new.

**Cut order if time is tight.** First, ranked suggestions (keep a plain list of opted-in backups). Second, the share link on the copy button (keep plain copy). Third, automatic refresh (keep a refresh button). Never cut the collision protection, the visible shortage or explicit acceptance.

**Out of scope for this release:** AI, chat, automatic messaging, food ordering, allergy guarantees, dish-name matching, preparation tracking and native apps.

If deployment blocks you, run the same code locally with `sam local start-api` and DynamoDB Local. Local and deployed entries are judged on the same criteria, but a hosted link is easier for judges to try.

## Demo script (target 2:40 to 2:50, under 3:00)

| Time | Show |
| --- | --- |
| 0:00 to 0:20 | The host, a winter potluck, and the question: do we have enough mains? |
| 0:20 to 1:00 | Two browsers claim the same biryani. One wins, the other gets a clear message and fresh options. Show the DynamoDB item version rising and the refusal in the logs. |
| 1:00 to 1:40 | A complete menu reads “All targets covered”. The biryani owner leaves and the board flips to 4 of 12, 8 short. |
| 1:40 to 2:20 | Backup volunteers appear without changing the total. A volunteer accepts 5 servings and the board reads 9 of 12, 3 short. Tap copy message. |
| 2:20 to 2:45 | The outcome, the limits (trusted groups, promises not deliveries) and the AI tools used. |

## Submission checklist

- Public repo with setup instructions, sample data, credits and licences. Check that no keys or tokens are in the files or the commit history.
- Writeup covering who it is for, why it matters in winter, what works, exactly where AWS fits, a deployed link and the AI coding tools used.
- YouTube demo under 3:00, public or unlisted, tested signed out.
- Submit through the event form before the deadline.

| Judging criterion | How FeastFlow answers it |
| --- | --- |
| Seasonal idea and impact | Winter dish list, festive gatherings, a real gap hosts face every year |
| AWS integration | DynamoDB conditional writes decide who owns a dish, with Lambda, API Gateway, Amplify and SAM around it |
| Usability | One board, plain-text shortages, a one-tap message for the group chat |
| Working execution | Release checks run as tests and again on the hosted build |
| Demo clarity | One scenario with a collision, a gap and a recovery |

## Change log from v1

- Added a winter-specific dish list and festive framing.
- Added the copy gap message helper (user-initiated, never sent automatically).
- Made backup acceptance a separate action bound to the offered category.
- Decided that the host cannot leave.
- Capped version-conflict retries at three, with a 503 response after that.
- Added the data model, code structure with a pure rules module, API contract and tech stack table.
- Added token hashing, least-privilege access and a rule that the board never returns credentials.
- Added five release checks and a unit-test layer.
- Added a dated delivery plan, a work split, a cut order, a demo script, a submission checklist and a judging map.
