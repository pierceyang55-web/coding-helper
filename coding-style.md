# Coding style

The single source of the code rules shared by CodingHelper and LeetPrep.
Edit only this file in the CodingHelper repo, then run `npm run sync-style`
(it rewrites `src/lib/coding-style.ts` and LeetPrep's `docs/coding-style.md`).

These apply to every solution, the brute force included.

## Google Python style (user, 2026-12-11)
- Python follows the Google Python Style Guide: `snake_case` for variables, functions,
  helpers and their parameters (`reversed_word`, `can_fit`, `word_to_count`), `CapWords`
  for classes, `CONSTANT_CASE` for module-level constants.
- Names the problem fixes stay exactly as given, so the code still runs on LeetCode: the
  method (`placeWordInCrossword`), its parameters (`targetSeconds`), and a design class's
  methods (`getRecent`). Everything you name yourself is `snake_case`.
- The main method gets a Google docstring: one summary line, a blank line, then the idea
  in a few lines, `Args:` / `Returns:` when they add something, and the complexity.
  A nested helper gets type hints and a one-line docstring:

        def can_fit(slot: List[str], candidate: str) -> bool:
            """Returns True if every letter already in slot matches candidate."""

- Lines stay within 80 characters where it does not hurt readability.
- Java keeps Java naming (`camelCase` variables and methods).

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

        # Next letter of name.
        if i < len(name) and name[i] == typed[j]:
            i += 1
            continue

        # Long press: same as the previous typed letter.
        if j > 0 and typed[j - 1] == typed[j]:
            continue
        return False

- Cases that do not exit (one of `==` / `>` / `<` runs, then the loop goes on) use
  `if / elif / else`, with no `continue` added just to flatten them, and a `# Case N:`
  comment above every branch; the `else` comment states its condition:

        # Case 1: same max on both sides, so pairs across the edge are new good paths.
        if max_value[root_a] == max_value[root_b]:
            good_path_count += max_count[root_a] * max_count[root_b]
        # Case 2: A has the bigger max, so B joins A.
        elif max_value[root_a] > max_value[root_b]:
            parent[root_b] = root_a
        # Case 3: max_value[root_a] < max_value[root_b], so A joins B.
        else:
            parent[root_a] = root_b

- Never use `zip`. Walk the sequences with an index:

        # Compare each adjacent pair of words.
        for i in range(len(words) - 1):
            first = words[i]
            second = words[i + 1]

- Data whose shape says what it means, over a packing trick: intervals are a list of
  `(start, end)` pairs, not one flat list where even index = start and odd index = end.
  More lines are fine when every step can be said in plain words ("find the overlapping
  intervals, merge them").
- Give a tested condition a name when the expression alone hides its meaning:
  `left_is_inside_interval = start_index % 2 == 1`, then `if left_is_inside_interval:`.

## Names
- Short names that say what the value holds: `left`, `seen`, `counts`, `indegree`.
- A dict (map) is named `key_to_value`, so the name says what it maps from and to:
  `song_id_to_name`, `song_id_to_listeners` (value is a set, so plural),
  `user_id_to_recent_song_ids`, `word_to_count`. Never a bare plural like `names`,
  `listeners` or `recent_by_user`: it reads like a list and hides the key. (Java:
  `songIdToName`.)
- A list of items is `xxx_list` or a plain plural of what it holds (`song_ids`). No
  abbreviations like `tmp`, `hist`, `ans` for a built list (`ans` is only the binary
  search answer index).
- A heap is named for what it holds plus `heap`: `free_room_heap`, `busy_room_heap`
  (trailing comment says the entry shape: `# (end_time, room)`). Never a bare `min_heap` /
  `max_heap` when there are two heaps, and never just `free_rooms`, which reads like a
  plain list. `heapq` is always a min-heap, so no `min` in the name; a max-heap stored as
  negatives says so: `neg_count_heap`. One heap whose job is obvious (Top K) may be just
  `heap`.
- Every value popped from a heap, queue or stack, and every tuple unpacked in a loop, gets
  a real name: `cost, i, j = heappop(heap)`, not `t, i, j`.
- The only one-letter names are the grid / index names below (`i`, `j`, `n`, `m`). No
  `x`, `y`, `t`, `h`, `d`, `w`, `r`, `c`: a coordinate on a line is `position`, a height
  is `height`, a time is `time`.

        # Each event: (position, negative height, right edge).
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
- Google style: a comment on its own line is a sentence, starting with a capital letter
  and ending with a period. A trailing comment (end of a line) may be a short phrase.
- A short comment on every piece of non-trivial logic, so a reader skimming only the
  comments gets the algorithm: every lookup table (what a key and a value are), the
  transformation that carries the trick, the main loop's invariant, the condition that
  detects the special case, the recursive base case.
- A constant, a table entry or what a variable holds: at the END of that line.
- An if / else or a block of logic: on its own line directly ABOVE it, with a blank line
  before the block.
- Complicated logic: one comment above each step, with a small example value.

        # The type comes from the counts: 33398 -> (1, 1, 3).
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

        # Each state = (row, col, removals_left).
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
