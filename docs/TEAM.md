# FeastFlow team handoff

**First handoff by Sunday, 20 December 2026 at 12:00 noon IST.** Work on your own branch. Abhi owns the backend, AWS, deployment and merging.

| Teammate | Branch | Only files you may edit | First handoff |
| --- | --- | --- | --- |
| Samarth | `samarth` | `README.md`, `docs/Writeup.md`, `docs/Demo.md` | Run the seeded dinner. Check the names, venue and serving totals against the actual board. Align the sample walkthrough, add confirmed team credits, and time the 2:45 demo aloud. Mark missing links as pending. |
| Samaksh | `samaksh` | `docs/QA.md` (create it) | Test the app in Chrome and Incognito. Check 390px and 1440px for clipping and unclear text. Record PASS/FAIL, steps, expected vs actual and a suggested fix for each problem. No coding required. |

**Both:** Everything outside your row is read-only, including `backend/src/rules/`, `backend/src/handler.ts`, `template.yaml`, `samconfig.toml` and the shared seed. Never commit secrets, .env files, invitation links, tokens or AWS credentials. Never deploy. Run all tests before every push.

## What I need from each teammate

Send Abhi these four items privately.

- [ ] GitHub username for repository access
- [ ] Confirmation of WeMakeDevs Winter Hacks registration/check-in and AWS Builder Center student verification
- [ ] Confirmation that Node.js and Java are installed, with versions
- [ ] Exact name to credit in the README

## Windows PowerShell setup

Install Git for Windows, Node.js 22.12+ (LTS), Java 17+, AWS CLI v2 and Google Chrome. Windows needs curl and tar for the first download. The CLI creates a local table with dummy credentials. **No AWS account, login, Docker or SAM needed.**

From a folder where you want the project, paste the HTTPS repo URL or the full path to Abhi's downloaded `FeastFlow-team.bundle` when prompted. Use your lowercase branch name from the table.

```powershell
git --version
node --version
java -version
aws --version
$branch = Read-Host 'Branch (samarth or samaksh)'
$source = Read-Host 'Repo URL or full bundle path without quotes'
git clone --branch $branch $source FeastFlow
Set-Location .\FeastFlow
git branch --show-current
npm.cmd install
```

Open four PowerShell tabs in that same FeastFlow folder. Keep the first three running.

| Tab | Command | Wait for |
| --- | --- | --- |
| 1 | `npm.cmd run dev:db` | Gatherings ready on port 8000 |
| 2 | `npm.cmd run dev:api` | API on port 3000 |
| 3 | `npm.cmd run dev` | http://127.0.0.1:5173 |
| 4 | `npm.cmd run seed:demo` | Open the printed guest link on your own computer |

For host controls, create a fresh dinner at the home page. Set mains to 12 and other targets to 0. Host claims 4 pulao. Join via the invite URL in Incognito and claim 8 biryani. Leave as the guest. Check that 8 are missing. Rejoin, offer 8 backup mains, then accept 5. Expect 3 short. Check both copy buttons without sending messages. Use Ctrl+C to stop each server. Stopping Java clears the local data.

## Hand back

In tab 4, check the branch and commit small edits. Stage only your own files. For example, Samarth can run `git add README.md` and Samaksh can run `git add docs/QA.md`. Repeat for each changed file in your row.

```powershell
git status --short --branch
git diff --cached
git commit -m "Describe the specific change here"
npm.cmd test
npm.cmd run test:http
npm.cmd run test:ui
```

Stop if a test fails and send Abhi the error. If you cloned a bundle, wait for GitHub access and run `git remote set-url origin (Read-Host 'GitHub HTTPS repo URL')` once. After all tests pass, push only your branch.

```powershell
git push -u origin (git branch --show-current)
git rev-parse --short HEAD
```

Message Abhi your branch, commit ID, changes, test results and blockers. Do not merge into main.
