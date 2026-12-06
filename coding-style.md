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
- A recursive helper (`dfs`, backtracking) is a nested function inside the method, not a
  separate method or a top-level function: it reads the outer `graph` / `grid` / tables
  directly, so only the values that change per call are parameters
  (`def dfs(currency, target, value, visited):`, not `self.dfs(graph, ...)`).
- "Easy to extend" means the smallest change point: usually one lookup table, never one
  function per case.
- Nothing unused, and nothing checked twice: no labels the code never reads, no guard for
  input the constraints rule out, no check for something already guaranteed earlier
  (a sentinel that keeps a heap non-empty means no `while heap and ...`).

## Readable code
- No clever one-liners: no comprehensions doing real work, no conditional expressions
  (`a if c else b`), no walrus operator, no several statements on one line, no tuple-shift
  updates (`a, b = b, a + b`), no long method chains. Use a plain loop and a plain if.
- When a branch ends with `continue` or `return`, write separate `if` blocks, not
  `if / elif / else`; the last case is a plain statement:

        # Next letter of name
        if i < len(name) and name[i] == typed[j]:
            i += 1
            continue

        # Long press: same as the previous typed letter
        if j > 0 and typed[j - 1] == typed[j]:
            continue
        return False

- Cases that do not exit (one of `==` / `>` / `<` runs, then the loop goes on) use
  `if / elif / else`, with no `continue` added just to flatten them, and a `# Case N:`
  comment above every branch; the `else` comment states its condition:

        # Case 1: same max on both sides -> pairs across the edge are new good paths
        if maxValue[rootA] == maxValue[rootB]:
            goodPathCount += maxCount[rootA] * maxCount[rootB]
        # Case 2: A has the bigger max -> B joins A
        elif maxValue[rootA] > maxValue[rootB]:
            parent[rootB] = rootA
        # Case 3: maxValue[rootA] < maxValue[rootB] -> A joins B
        else:
            parent[rootA] = rootB

- Never use `zip`. Walk the sequences with an index:

        # Compare each adjacent pair of words
        for i in range(len(words) - 1):
            first = words[i]
            second = words[i + 1]

- Data whose shape says what it means, over a packing trick: intervals are a list of
  `(start, end)` pairs, not one flat list where even index = start and odd index = end.
  More lines are fine when every step can be said in plain words ("find the overlapping
  intervals, merge them").
- Give a tested condition a name when the expression alone hides its meaning:
  `leftIsInsideInterval = startIndex % 2 == 1`, then `if leftIsInsideInterval:`.

## Names
- Short names that say what the value holds: `left`, `seen`, `counts`, `indegree`.
- A dict (map) is named `keyToValue`, so the name says what it maps from and to:
  `songIdToName`, `songIdToListeners` (value is a set, so plural), `userIdToRecentSongIds`,
  `wordToCount`. Never a bare plural like `names`, `listeners` or `recentByUser`: it reads
  like a list and hides the key. snake_case code uses the same shape: `song_id_to_name`.
  A list of items is `xxxList` or a plain plural of what it holds (`songIds`).
- A heap is named for what it holds plus `Heap`: `freeRoomHeap`, `busyRoomHeap` (trailing
  comment says the entry shape: `# (endTime, room)`). Never a bare `minHeap` / `maxHeap`
  when there are two heaps, and never just `freeRooms`, which reads like a plain list.
  `heapq` is always a min-heap, so no `min` in the name; a max-heap stored as negatives
  says so: `negCountHeap`. One heap whose job is obvious (Top K) may be just `heap`.
- Every value popped from a heap, queue or stack, and every tuple unpacked in a loop, gets
  a real name: `cost, i, j = heappop(heap)`, not `t, i, j`.
- The only one-letter names are the grid / index names below (`i`, `j`, `n`, `m`). No
  `x`, `y`, `t`, `h`, `d`, `w`, `r`, `c`: a coordinate on a line is `position`, a height
  is `height`, a time is `time`.

        # Each event: (position, negative height, right edge)
        for position, neg_height, right in events:

- Every 2D input or table (grid, matrix, board, `points`, a DP table; BFS, DFS, Dijkstra,
  DP, sweeps): `n = len(grid)` rows, `m = len(grid[0])` columns, each on its own line;
  loop `i` over rows and `j` over columns; directions `di, dj`, neighbour `ni = i + di` and
  `nj = j + dj` on their own lines. Never `r / c`, `row / col` as loop indices, `nr / nc`,
  `dr / dc`, and never `n` for the column count.

        n = len(points)  # rows
        m = len(points[0])  # columns
        for i in range(1, n):
            for j in range(m):

## Comments
- Every comment is in English, never Chinese, whatever language the prose around the
  code uses. When the user's own code has a Chinese comment, translate it to English.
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
  `if (i, j) in visited:`. Never `set((0, 0))`, which builds `{0}`, not a set holding the tuple.
- Never write a set literal (`visited = {start}`): it looks like a dict. Build a set with
  `set()`: `visited = set([start])`, `seen = set()`.
- A DP row or table is a fixed-size array filled by index (`cur = [math.inf] * n`, then
  `cur[j] = ...`), never an empty list grown with `append`.

## BFS template
- `visited = set()` starts empty; the `deque` starts with the start state.
- Each pop, in this order: check the goal, skip the state if it is already in `visited`,
  add it to `visited`, then push the neighbours that are not visited yet. Dijkstra marks
  visited the same way, on pop.
- For a number of steps, go level by level with `for _ in range(len(queue)):` and
  `steps += 1` after each level:

        # Each state = (row, col, removals_left)
        visited = set()
        queue = deque([(0, 0, k)])
        steps = 0

        while queue:
            for _ in range(len(queue)):
                i, j, removals_left = queue.popleft()

                if i == n - 1 and j == m - 1:
                    return steps

                if (i, j, removals_left) in visited:
                    continue
                visited.add((i, j, removals_left))

                for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ni = i + di
                    nj = j + dj

                    if 0 <= ni < n and 0 <= nj < m:
                        next_removals_left = removals_left - grid[ni][nj]

                        if next_removals_left >= 0 and (ni, nj, next_removals_left) not in visited:
                            queue.append((ni, nj, next_removals_left))
            steps += 1
        return -1

## Binary search template
- Names `left = 0`, `right = n - 1`, `ans`, `mid = (left + right) // 2`, `while left <= right`.
- Compare as `arr[mid] ... target` (`arr[mid]` on the left, never `target ... arr[mid]`). The
  `if` condition is exactly what the search looks for, so `ans = mid` is always in the `if`
  branch. `ans` starts at `n` for "first" searches and at `-1` for "last" searches.
- A comment above each search: first / last, the comparison and an example.
- The 4 cases:

        # First index > target: [1, 4, 6], target = 4 -> 2
        if arr[mid] > target:
            ans = mid
            right = mid - 1
        else:
            left = mid + 1

        # First index >= target: [1, 4, 6], target = 4 -> 1
        if arr[mid] >= target:
            ans = mid
            right = mid - 1
        else:
            left = mid + 1

        # Last index <= target: [1, 4, 6], target = 4 -> 1
        if arr[mid] <= target:
            ans = mid
            left = mid + 1
        else:
            right = mid - 1

        # Last index < target: [1, 4, 6], target = 4 -> 0
        if arr[mid] < target:
            ans = mid
            left = mid + 1
        else:
            right = mid - 1

## Before answering
The code must run as written: no pseudocode, no elisions. Reread every code block against
every section above and fix what breaks a rule.
