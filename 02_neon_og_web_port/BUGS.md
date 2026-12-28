# Bugs from the original Lua version

Notes on bugs in the original LÖVE2D `main.lua` and how this web port handles them.

## Fixed gameplay quirks

- `click_n_eggs` out-of-order clicks didn't count (`main.lua:798-811`): `current_task.hit_idxs` was a sparse Lua table keyed by egg index, and progress was computed with `#current_task.hit_idxs`. Because Lua's `#` operator only counts contiguous keys starting from `1`, clicking egg 2 first left progress at `0` until egg 1 was clicked (and clicking eggs 1 and 3 counted as `1`). The JS port tracks clicked indices in a `Set` and uses `hitIdxs.size`, so clicking any distinct eggs in any order counts normally.

## Fixed bugs

- Delayed first egg on initial launch (`main.lua:217, 225`): `reset_game()` called `spawn_egg()` before setting `conveyor_moving = true`, so on the very first run from the splash screen `spawn_egg()` bailed out and you waited ~1.6s for the first egg (whereas restarting after a game over spawned it immediately). The JS port sets `conveyorMoving = true` before calling `spawnEgg()`.
- Victory fadeout skipped on replay (`main.lua:524-526, 705-709`): `fade_t` kept incrementing on the scores screen and was never reset in `reset_game()` or on win, so winning on a second playthrough immediately skipped the victory fadeout. The JS port resets `fadeT = 0` in `resetGame()` and on win.
- Post-win task reset cascade (`main.lua:705-709, 750-751`): `complete_task()` still called `reset_task_progress()` after winning with zero eggs left, which caused `setup_current_task()` to auto-complete leading click tasks during the victory fadeout (playing `finish_task.wav`, spamming `"task completed!"`, leaving tasks partially reset on the victory screen, and risking infinite recursion if all 12 tasks were click tasks). The JS port skips `resetTaskProgress()` once the game leaves `SCREEN.game`.
- Failing the last egg counted as clearing the basket (`main.lua:609-622, 701-719`): losing the last egg of a basket while `lives >= 2` fell into the basket-cleared path in `remove_first_egg()`, incrementing `baskets_cleared`, adding the next task, refunding the lost life, and even winning on the final basket. The JS port passes `cleared` into `removeFirstEgg(cleared)` and refills the current basket without clearing/advancing/healing/winning when the last egg fails.
- Loose `mousepressed` guards (`main.lua:767-777`): there was no early `return` after `reset_game()` (so clicking near the spawn point could click egg 1 on the same click), no `SCREEN.fadeout` guard (so clicking eggs during game-over fadeout still incremented `eggs_cleared`), and no mouse-button check (right/middle click also acted as left click). The JS port returns after `resetGame()`, ignores clicks outside `SCREEN.game`, and only triggers on left click.
- `is_in_egg()` 1-indexing crash and 1px offset (`main.lua:32-39, 756-765`): `EGG_HITBOX` was 1-indexed (`1..128`), so clicking when `0 <= rel.y < 1` floored to `0` and indexed `EGG_HITBOX[0]` (`nil`), throwing a Lua runtime error (`attempt to index a nil value`), and hitboxes were shifted by 1 pixel. The JS port uses 0-indexed `0..width-1`, `0..height-1` bounds.

## OG preserved bugs (`bugs!?` toggle)

A `bugs!?` tickbox in the bottom-right corner (available on the title screen, in-game, and on the scores screen) defaults to ticked (`true`) so the original quirky behaviors stay intact. Unticking it fixes all three below so they behave sensibly:

- Overlapping egg double-complete (`main.lua:788-797`): the `click_any_xcol` and `click_any_striped` loops in `mousepressed` do not `break` after calling `complete_task()`. Clicking where two striped eggs overlap calls `complete_task()` twice in one click, auto-completing the next task. Unticking `bugs!?` breaks out of the loop after the first match.
- Framerate-dependent egg fall speed (`main.lua:576-577, 600-601`): `egg.y = egg.y + egg.vdown` omits `* dt`, so eggs fall faster on higher refresh-rate monitors. Unticking `bugs!?` scales fall displacement by `60 * dt` (matching the original 60 FPS fall speed at any refresh rate).
- `conveyor9.png` skipped (`main.lua:57-60, 446`): `CONVEYOR_FRAMES` was populated at keys `0..9`, and Lua's `#CONVEYOR_FRAMES` ignored index `0`, evaluating to `9` and never rendering frame 9. Preserved when `bugs!?` is ticked via `CONVEYOR_FRAMES.length - 1`; unticking `bugs!?` plays all 10 frames (`0..9`).
