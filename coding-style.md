# Coding style

The single source of the code rules shared by CodingHelper and LeetPrep.
Edit only this file in the CodingHelper repo, then run `npm run sync-style`
(it rewrites `src/lib/coding-style.ts` and LeetPrep's `docs/coding-style.md`).

These apply to every solution, the brute force included.

## Simplest code first
- Write the simplest readable code that meets the stated requirements.
- Start with ONE top-level function. Add a helper or abstraction only when the problem
  needs it now (recursion, a class the problem asks you to design) or it removes real
  duplication. A step that runs once (building a graph, the main loop, the final check)
  stays inline. Before answering, try inlining each helper and each variable used once.
- "Easy to extend" means the smallest change point: usually one lookup table, never one
  function per case.
- Nothing unused, and nothing checked twice: no labels the code never reads, no guard for
  input the constraints rule out, no check for something already guaranteed earlier
  (a sentinel that keeps a heap non-empty means no `while heap and ...`).

## Readable code
- No clever one-liners: no comprehensions doing real work, no conditional expressions
  (`a if c else b`), no walrus operator, no several statements on one line, no tuple-shift
  updates (`a, b = b, a + b`), no long method chains. Use a plain loop and a plain if.
- Never use `zip`. Walk the sequences with an index:

        # Compare each adjacent pair of words
        for i in range(len(words) - 1):
            first = words[i]
            second = words[i + 1]

## Names
- Short names that say what the value holds: `left`, `seen`, `counts`, `indegree`.
- Every value popped from a heap, queue or stack, and every tuple unpacked in a loop, gets
  a real name: `cost, i, j = heappop(heap)`, not `t, i, j`.
- The only one-letter names are the grid / index names below (`i`, `j`, `n`, `m`). No
  `x`, `y`, `t`, `h`, `d`, `w`, `r`, `c`: a coordinate on a line is `position`, a height
  is `height`, a time is `time`.

        # Each event: (position, negative height, right edge)
        for position, neg_height, right in events:

- Grids, in every grid problem (BFS, DFS, Dijkstra, DP): `n = len(grid)` rows,
  `m = len(grid[0])` columns, `i` = row, `j` = column, directions `di, dj`, neighbour
  `ni = i + di` and `nj = j + dj` on their own lines. Never `r / c`, `nr / nc`, `dr / dc`.

## Comments
- A short comment on every piece of non-trivial logic, so a reader skimming only the
  comments gets the algorithm: every lookup table (what a key and a value are), the
  transformation that carries the trick, the main loop's invariant, the condition that
  detects the special case, the recursive base case.
- A constant, a table entry or what a variable holds: at the END of that line.
- An if / else or a block of logic: on its own line directly ABOVE it, with a blank line
  before the block.
- Complicated logic: one comment above each step, with a small example value.

        # Type comes from the counts: 33398 -> (1, 1, 3)
        pattern = tuple(sorted(counts.values()))

- Code that already reads clearly stays bare: imports, counters, returns, a plain loop.

## Python data structures
- Every key -> list / set / count map is a `collections.defaultdict`
  (`graph = defaultdict(set)`, `indegree = defaultdict(int)`), read directly
  (`if graph[u]:`). Never `setdefault`, `.get(key, [])`, `.get(key, 0)`, or
  `if key not in d: d[key] = ...`. To register a key with no entries:
  `indegree[ch] += 0`, with a comment saying why.
- A queue is `collections.deque` with `popleft()`, never `list.pop(0)`.
- `visited` is always a set, never a boolean array: `visited.add((i, j))`,
  `if (i, j) in visited:`. Build a non-empty one as a literal, `visited = {(0, 0)}`;
  never `set((0, 0))`, which builds `{0}`.

## BFS template
- `visited` and the `deque` start together, both holding the start state, before the loop.
- Mark a state visited when it is ADDED to the queue, not when it is popped, so it is
  queued once. (Dijkstra is the exception: it marks on pop.)
- For a number of steps, go level by level and check the goal right after popping:

        # Each state = (row, col, removals_left)
        visited = {(0, 0, k)}
        queue = deque([(0, 0, k)])
        steps = 0

        while queue:
            # One level = every state reachable in exactly `steps` moves
            for _ in range(len(queue)):
                i, j, removals_left = queue.popleft()

                if i == n - 1 and j == m - 1:
                    return steps

                for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ni = i + di
                    nj = j + dj

                    if 0 <= ni < n and 0 <= nj < m:
                        next_removals_left = removals_left - grid[ni][nj]

                        # Mark visited when queued, so each state enters the queue once
                        if next_removals_left >= 0 and (ni, nj, next_removals_left) not in visited:
                            visited.add((ni, nj, next_removals_left))
                            queue.append((ni, nj, next_removals_left))
            steps += 1
        return -1

## Before answering
The code must run as written: no pseudocode, no elisions. Reread every code block against
every section above and fix what breaks a rule.
