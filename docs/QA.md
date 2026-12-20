# FeastFlow — QA & Testing Report
**Tester:** Samaksh Soni  
**Branch:** `samaksh`  
**Environment:** Windows 11, Google Chrome, Localhost (`http://127.0.0.1:5173`)  
**Date:** Sunday, 20 December 2026

## 1. Functional Testing Summary
| Flow / Feature | Status | Notes |
| --- | --- | --- |
| Local setup (`dev:db`, `dev:api`, `dev`) | Pass | DynamoDB Local, API (`:3000`), and Vite frontend (`:5173`) started cleanly. |
| Claim dish flow | Pass | Real-time counters update accurately (e.g., `0 of 12` → `5 of 12`), `"Saved"` toast appears, button switches from `Claim` to `Release`. |
| Quantity selector (`+` / `-`) | Pass | Servings update properly and `"Cover the gap"` recalculates automatically (e.g., Undhiyu 4 servings). |
| Release dish flow | Pass | Verified `Release` buttons appear and update state properly. |
| Mobile responsiveness (iPhone SE `375 × 667`) | Pass | Cards, buttons (`Claim`/`Release`), and text fit cleanly with no horizontal overflow in the Drinks/Desserts view. |

## 2. Bugs Identified

### Bug #1: Duplicate React Key (`360`) in `Banner.tsx`
- **Severity:** Medium
- **Location:** Event page (`/?event=...`) — `Banner.tsx`
- **Console Error:** `Encountered two children with the same key, '360'. Keys should be unique so that components maintain their identity across updates.`
- **Frequency:** Triggers repeatedly on page load and state updates (seen 10+ times in Console).
- **Impact:** Can cause duplicate/omitted child elements or unexpected UI glitches during re-renders.
- **Suggested Fix:** Update the list rendering inside `Banner.tsx` to use a unique `key` prop for each child element.

### Minor Observation: Narrow-pane text wrapping
- **Severity:** Low
- **Location:** Event header & gathering details section
- **Details:** At extremely narrow viewport widths (when DevTools side-panel shrinks the page below standard mobile width), `overflow-wrap: anywhere` causes words like `dinner`, `GATHERING`, `Sunday`, and `December` to break awkwardly mid-word. Standard mobile (`iPhone SE 375px`) looks fine.

### Non-app Warning (Ignored)
- Chrome DevTools showed a `[Intervention] Slow network... chrome-extension://...Satoshi-Variable.ttf` warning. This originates from a local browser extension, not FeastFlow.
-