# FeastFlow | Winter Hacks 2026

At a Christmas potluck for twelve, the friend bringing eight portions of biryani cancels. Four portions of pulao remain. A crowded group chat can make it hard to tell who has actually committed to covering the gap.

FeastFlow gives small groups a shared menu for winter gatherings such as Lohri, Sankranti and Christmas. Guests claim dishes and pledge servings. When someone leaves, the board updates the shortage for each course. The host can copy a precise request for help. A volunteer offering eight portions changes no totals until they accept a replacement. If they commit five, everyone sees that three are still needed.

The React app is designed for Amplify Hosting. API Gateway routes requests to a Node.js Lambda. Each gathering occupies one DynamoDB item. When two guests claim the same dish, a conditional write checks the version. The losing request reloads the gathering and returns the updated menu with a conflict message. The handler logs the refusal for CloudWatch.

We verified the competing claims and independent writes against DynamoDB Local. The board tracks promises in trusted groups of up to 20. Anyone with the invite can view the gathering, and losing device storage means losing that participant identity.

Team — Abhi, Samarth and Samaksh. AI development tools — OpenAI Codex and Anthropic Claude.

- Hosted app — [add Amplify URL]
- Public repository — [add repository URL]
- Demo — [add YouTube URL]
