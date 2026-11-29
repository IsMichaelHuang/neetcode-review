# A Stable Today Order Implementation Plan

## Context

Michael asked for autonomous improvements. A browser pass found this
fault. On the Today page, a rating can move a row. With four new
Medium problems, a rating on row 2 moved that problem to row 1. The
cause is in `buildToday`: problems rated today go first, sorted by
id, and the open problems follow. So the row numbers change after a
press, and the next problem is not in the place where it was.

DESIGN.md says "Nothing moves on load or on a press." The jump goes
against that rule and against product principle 1: "The next problem
comes first."

**Goal:** A rating that he presses on the Today page never moves a
row. All day, the list keeps the order that it had before the first
rating of the day. An import or a rating from another device can
still add a row in the middle of the list.

**Non-goals:** No change to which problems the list picks. No change
to the level sort: Easy, then Medium, then Hard, then other levels.
No change to the done count, the waiting count, the Problems table,
or the Topics page.

## Decisions

- The day order is the order that the list has with no rating of
  today. For each problem, only entries with `date < today` count.
  The test is `<`, not `!==`, so an entry dated after today (a clock
  change, an import) does not change the key either:
  - A problem with such entries comes first. They sort by the due
    date from those entries, then by id.
  - A problem with none is new. New problems follow, in the order
    of `startOrder`.
- `buildToday` returns one more field, `queue`: the picked problems
  (`done` and `open` together) in the day order. `done`, `open`, and
  `waiting` do not change.
- `src/app.js` shows `byLevel(queue)` in place of
  `byLevel([...done, ...open])`. `byLevel` is a stable sort, so the
  day order stays inside each level.
- This replaces one decision of `docs/plans/sort-today-by-level.md`:
  "A problem that he rates today moves to the top of its level
  group." That plan is a record of its own change, so it stays as
  it is.
- A problem that was rated today but was not due at the start of
  the day (for example, from an import) sorts by its old due date,
  after the due problems that come before that date.

## Acceptance criteria

1. Given four new problems, when he rates row 2, then the queue
   order is the same as before the rating.
2. Given due and new problems, when he rates a due problem and a new
   problem, then the queue order is the same as before the ratings.
3. Given a problem that was due and is rated Failed today, it keeps
   its place, although its new due date is tomorrow.
4. The same problems are picked as before for every state: `done`,
   `open`, and `waiting` do not change.
5. The level sort still applies: Easy, Medium, Hard, then others.

## Task (one dev agent)

Files: `src/queue.js`, `src/app.js`, `tests/queue.test.js`,
`tests/app.rate.test.js`.

Red step: first add `queue: [...done, ...open]` to the result of
`buildToday` (the present order), so that the new tests fail on the
order and not on a missing field.

Tests first, in `tests/queue.test.js`, each with hard-coded ids:

- AC1: four new problems in four topics. Build with no rating, and
  with a rating of today on the second one. `queue` ids are equal.
- AC2 and AC3: two due problems (failed on two old dates) and two new
  ones, target 4. Rate one due problem Failed today and one new
  problem Clean today. `queue` ids equal the ids with no rating.
  `done`, `open`, and `waiting` equal hard-coded values (AC4).
- A second rating of the same problem on the same day keeps its row.
- A problem with an entry dated after today keeps the same key.
- A lower target (the done count or less): `open` is empty, and
  `queue` is the done problems in the day order.
- A problem with an old entry that is not due yet, rated today,
  sorts by its old due date, after the due problems before it.
- The present tests `done is sorted by id` and `a rating for an id
  that is not in problems changes nothing` stay as they are.

In `tests/app.rate.test.js`:

- New: one test through `createApp`. Rate the second row of the view
  queue, then make sure that the view queue ids are the same as
  before.
- Change: `today shows Easy, Medium, Hard and picks the same
  problems` (line 280) pins the old order. There, `add-two-numbers`
  has only a rating of today, so it is new and sorts after the due
  problems of its level. The expected order becomes
  `balanced-binary-tree`, `anagram-groups`, `coin-change`,
  `add-two-numbers`, `find-median-in-a-data-stream`. Make sure of
  this by hand from `startOrder` before the edit. The level sort
  (AC5) stays covered by this test and the `byLevel` tests.

Code: in `src/queue.js`, sort the picked problems with a key from
the history before today. Use `replay` on that part of the history,
and the index in `startOrder` for new problems. Keep the file under
400 lines and each line under 80 characters.

## Docs

- `README.md`, Pages: say that a rating does not move a problem in
  the Today list.
- `PRODUCT.md`, Capabilities: the same, in one sentence.

## Verification

- `npm test` and `npm run limits` pass.
- Browser: with four new problems, rate row 2 and row 4 by key and
  by click. The row numbers and titles stay in place.

## Risks

- The sort runs on each paint. It walks about 110 problems, so the
  cost is small.
- Rollback: revert the merge commit. No stored data changes.

## Review log

Two Sonnet reviewers (correctness, tests and docs). No blocker in
the design. Fixed: one present test pins the old order, so the plan
names it. The red step adds a stub `queue`, so the new tests fail on
the order. The goal now excludes an import and another device. The
key uses `date < today`. New tests: a second rating, a future entry,
a lower target, and a problem that was not due.

## Browser pass

The pass ran on this branch with no saved ratings, on four new
Medium problems.

- Key 2 with the focus on the row 2 title link: pass. The row is
  rated Struggled, all four rows stay in place, and the focus lands
  on the pressed Struggled button. Before this change, the same key
  moved that row to row 1.
- A click on Failed in row 4: pass. All four rows stay in place.

## Four questions

1. Regressions. `buildToday` returns one more field, `queue`. Its
   callers are `src/app.js` and the tests, and both change in the
   same commit. A row that was rated today no longer moves to the
   top of its level group. This is the intended change, and the
   README and PRODUCT.md say so. A rating from an import or another
   device can still add a row in the middle of the list.
2. Security. None found. The change adds no input, no storage key,
   and no network call. It only sorts problems that the page picked.
3. Efficiency. None found. Each paint runs `startOrder` one more
   time on about 110 problems and `replay` on at most 10 histories.
4. More tests. None left. The unit tests cover a second rating, a
   Failed rating, a future entry, a lower target, and a problem that
   was not due. The browser pass covers the key and the focus.
