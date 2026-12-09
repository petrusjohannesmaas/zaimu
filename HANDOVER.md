# Handoff: zaimu #20, after apply

Branch: `20-finish-app-shell`, last commit `42cb278`. Only this handoff and the five untracked root images sit outside the branch. Both are uncommitted and must stay that way.

## Where it stopped

Both remaining sub-issues are built and closed, and the parent is in Review.

- #24 Describe the shared shell in the README: closed at `b581370`. Four Done when boxes ticked.
- #25 Remove the old profile initials helper: closed at `42cb278`. Two Done when boxes ticked. The light queue run, task 1154, passed with 2 files and 16 tests.

All five sub-issues of #20 are closed.

## Test results for commit 42cb278

All three suites ran at snapshot `b25e6e1c63ac` and passed. The task ids and counts are in the comment on #20.

- Task 1157, frontend unit: 25 files, 124 tests passed. The count is 124, not 128, because #25 removed the four old `initials` tests.
- Task 1156, Rust unit: 136 tests passed.
- Task 1155, end to end: 15 feature files, 85 scenarios, 680 steps passed. The log holds only session-cleanup warnings from the restart scenarios.

## Running in the test queue

None.

## Next

1. Run `/verify 20` for cycle 2 in the senior session. Reuse tasks 1155, 1156 and 1157 if `test-queue result` says the code has not changed.
2. Tick outcomes 6 and 9 on the parent when their evidence is present. Outcome 6 is the burn overlay assertion at `d55c12e`; outcome 9 is the README section at `b581370`.
3. On a pass, submit `npm run desktop:bundle` through the heavy queue for the branch's last commit, then tell the user to run `desktop-pull zaimu` on the laptop.

## Keep in mind

- Do not edit the shared shell in `src/lib/components/shell/`. It is copied from `~/Code/app-shell`.
- Do not commit this handoff or `cat.png`, `chatgpt-images.png`, `grok-images.jpg`, `shot-20261027-230034.png` and `zaimu-logo.png`.
