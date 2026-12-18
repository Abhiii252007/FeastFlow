# FeastFlow demo · 2 minutes 45 seconds

Use the [sample gathering](../README.md#sample-gathering-and-verification). Start with Ravi's four servings of Pulao. Join Asha, Dev and Noor in separate browser profiles. Prepare the two biryani forms. Crop private links, account details and participant credentials from the recording. Show only the DynamoDB version and the relevant CloudWatch log lines.

### 0:00–0:20 · The host

Show Ravi’s board and the winter menu.

“Twelve friends are meeting for Christmas dinner. Ravi has four servings of pulao. He needs to know how many more mains to ask for. FeastFlow shows eight missing, even if the group has plenty of dessert.”

### 0:20–1:00 · One dish, two claims

Show the starting version. Submit both claims together. Pause on the conflict message, refresh both views and show the version and refusal log.

“Asha and Dev each want to bring eight servings of veg biryani. Both saw it available. Watch what happens when they claim it together. One wins. The other sees a fresh menu with the dish taken. The DynamoDB version went up just once. Lambda checks the version on every save and rechecks a conflicting request against the latest menu. Here’s the refusal in CloudWatch.”

### 1:00–1:40 · One hour before dinner

Show “All targets covered”. Leave from the winning guest’s window. Switch to the host and wait for the next refresh.

“Four servings of pulao plus eight of biryani cover all twelve guests. Now imagine the biryani cook has to cancel an hour before dinner. They leave the gathering. Their claims and backup offer disappear. The dish opens up again, and Ravi sees four of twelve, eight short. If no volunteer is available, he can arrange a purchase. The gap stays open.”

### 1:40–2:20 · Recover five servings

Offer eight mains as Noor. Show the unchanged count. Accept five servings of Dal makhani in the recovery view. As Ravi, copy the gap message and show its text with the link obscured.

“Noor can help with up to eight servings. That’s an offer, so the count stays at four. She checks her ingredients and commits to five servings of dal makhani. Now there are nine mains. Her remaining capacity is three. Ravi copies the exact shortage and invitation into a message he can share himself.”

### 2:20–2:45 · Outcome and limits

Hold on the updated menu. Show team and AI credits.

“The group knows who owns each dish and exactly how many servings are still missing. FeastFlow works for trusted gatherings of up to twenty people. It tracks commitments and cannot verify delivery. We’re Abhi, Samarth and Samaksh, and we used Codex and Claude during development.”
