# FEATURE-9 — Order filmed takes using camera timecode

**Status:** PLANNED

## Goal and measurable outcome

Record takes next to their script parts in the offline PWA and turn the exported take list into a camera-file rename plan without transcribing audio. A shoot with out-of-order filming and repeated takes produces clips sortable in script order, with all confidently matched retakes preserved.

## Current repository evidence

- `apps/script-viewer/viewer.html` contains the existing `record` checkbox. `viewer.js` saves recorded status, while `storage.js` owns the IndexedDB topic state and serializes writes.
- The PWA already imports numbered scriptwriter parts and offers a separate JSON export for checkmarks. `tests/viewer.spec.cjs` covers the offline recording workflow and JSON export, and `tests/storage.spec.cjs` covers storage and topic reimport.
- `apps/script-viewer/core.js` returns parts in Markdown order. The scriptwriter's `rules/story_format.md` preserves IDs when inserting parts, so a valid story can have part IDs out of lexical order. The PWA's `storage.js` already preserves checkmark entries for IDs missing from a reimport.
- In film-gomba-scriptwriter, the current CLI runs from the video directory and stores the index and logs in a sibling workspace. Its Python runtime already uses FFmpeg tools. The current CLI, implementation, and workspace are outside this feature.
- Sample DJI clips expose a video-stream `timecode` tag and an offset-qualified `creation_time`. One tag is `11:16:03;14`, so the supported path must handle drop-frame notation. Camera timecode and the phone clock require calibration.

## Agreed decisions

- Add a red Record button beside the completed checkbox. Each press appends a take for the active part in a separate list and records the phone time. Checkmarks keep their own state.
- Export the active story's take list alongside its script order. Use the first recorded take and the first camera clip as the automatic calibration pair.
- Put the exported script position first in each destination filename. Keep the stable part ID and sort retakes within that position.
- The first CLI command computes and saves the clock offset before ordering. The ordering command reads the saved offset, produces a dry-run, and leaves actual renaming to a separate apply command.
- Install the new CLI in an isolated folder in film-gomba-scriptwriter. All three commands run from the source video folder. Give this workflow its own sibling workspace with an index file and a logs subdirectory consistent with the existing layout.

## MVP in scope

- [ ] Capture, display, persist, and export multiple takes per part in the offline PWA. - TODO
- [ ] Read the exported list and camera metadata, select the first pair automatically, and store the offset separately. - TODO
- [ ] Match takes, report unresolved items, and dry-run or apply script-ordered video names. - TODO

## Explicitly out of scope

- Live camera control or timecode transfer, audio transcription, automatic best-take selection, cross-device PWA sync, multicamera calibration, and NLE timeline generation.
- Changes to the existing index, normalize, or rename commands, their code or workspace, and changes to the numbered story import format.

## Acceptance criteria

- The red Record button is accessible and available for a selected numbered scriptwriter part. A press samples the phone clock immediately and appends exactly one take after a successful IndexedDB write. Revisiting a part or restarting offline restores its list. Reimport of the same topic preserves takes for stable part IDs. Older topics open with empty lists. The checkbox can be changed independently.
- The separate JSON download exports the active topic, its full current Markdown part order regardless of filters, and all takes for those parts. Exported timestamps use UTC with milliseconds. Reimport keeps takes for removed IDs in local storage and shows how many are excluded beside the take-export control. If a removed ID returns, its takes become visible and exportable again.
- `w_timecode_calibrate --takes /path/to/recorded-takes.json` selects the earliest exported take and the earliest camera clip by offset-qualified clip creation time. It validates camera metadata, computes the signed offset, and publishes one `reference.json` containing the export snapshot and calibration together. It prints the chosen pair and offset. Missing, tied, or inconsistent inputs stop calibration, and interruption before publication leaves the previous complete reference usable.
- `w_timecode_order` reads the saved reference, pairs clips one-to-one, and writes matched rows in exported part order. The destination format for one take is `POSITION_ID_original-stem.ext`. Retakes use `POSITION_ID_01_original-stem.ext`, `POSITION_ID_02_original-stem.ext`, and so on, ordered by capture timestamp and take ID. `POSITION` is the one-based index in the full `partOrder`, zero-padded to the same width throughout the batch (at least three digits, expanded to fit the full list). For IDs ordered `001-001-001`, `001-001-003`, `001-001-002`, destination names start with `001_001-001-001_`, `002_001-001-003_`, and `003_001-001-002_`. Retain the original extension. CSV columns are `original_filename,id,normalized_filename`, with the original basename including its extension, the stable part ID, and the destination stem.
- Unmatched or ambiguous clips and marks are reported without speculative IDs. Dry-run displays the plan and returns a failure status when unresolved input prevents apply. Apply rechecks the reference, plan, batch, and destinations before moving any media. A destination created after preflight is protected as well. If interrupted after moving any clip, apply reports the recovery command and blocks further apply until the original names are restored.
- All three CLI commands run from the video directory. Outputs go to the sibling `<video-directory>-timecode-w/` with `logs/`, `index.csv` after ordering, and the timecode artifacts. Renamed clips stay in the source directory. The existing Whisper workspace and CLI are untouched.

## Architecture and state ownership

The PWA is the authority for capture marks and script order. Extend the active IndexedDB topic with an optional `takesByPartId` object whose arrays contain `{takeId, capturedAtUtc}` records. Append inside the existing write transaction, verify membership against the latest saved script part IDs, and acknowledge success after commit. Use UUID take IDs and ISO 8601 UTC strings with milliseconds. Export version 1 as `{schemaVersion, topicId, partOrder, takesByPartId}`, with `schemaVersion` set to 1. Read the saved Markdown and take map from the same IndexedDB snapshot. Derive `partOrder` from all parsed parts in Markdown order and include take-map keys only from that list. Reuse membership in that list to count excluded takes, so current filters have no effect on the count or export. Retain the existing checkmark export contract.

Keep the new source, commands, tests, and usage docs in film-gomba-scriptwriter's new `timecode_workflow/` folder. Put the three executable commands under its `bin/` subfolder and document how to add that directory to PATH or run each command by absolute path. Use only its own Python modules, the standard library, and `ffprobe`. The PWA JSON file is the cross-repository contract, and `reference.json` is the authority for the calculated offset. There is no network API or API bump.

Discover top-level `.mp4` and `.mov` files case-insensitively, skipping macOS `._` sidecars. Probe the first real video stream with `ffprobe -v error -select_streams V:0 -show_streams -show_format -of json -i <absolute-clip-path>`. Read `streams[0].tags.timecode`, `streams[0].r_frame_rate`, and offset-qualified `creation_time` from the stream or format tags. If both creation timestamps exist, require them to denote the same instant. Support 29.97 DF at exactly 30000/1001 fps and colon-delimited non-drop timecode at 24, 25, 30, or 30000/1001 fps. Validate frame labels, including skipped DF labels. Reject mixed rates or counting modes and missing or unsupported metadata. Convert frame counts to rational seconds.

Sort clips by creation instant in UTC and reject ties. For each successive clip, compare its timecode elapsed time with creation-time elapsed time, both from the preceding clip and from the reference clip. Consider the current timecode day and at most one rollover per batch, using the frame count of a full day in the selected mode. Accept only one strictly increasing candidate within two seconds of both creation-time deltas. The two-second tolerance allows for whole-second metadata and small clock differences. If a candidate rolls over, the raw label must decrease. Reject a batch when these checks detect a reset or timing is inconclusive. The operator uses one continuously running camera clock for the batch, since a reset that reproduces the expected timing is indistinguishable from normal timecode in these fields.

Store the reference take ID, original filename, both measured times, timing mode, signed `offsetSeconds = phoneUtcSeconds - cameraTimecodeSeconds`, the probed source batch, and the exact UTF-8 take export with its checksum in `reference.json`. Store the offset as a numerator and denominator to preserve precision. Flush the complete temporary file in the same workspace and publish it with one atomic replacement. Ordering and apply read the snapshot and offset from that single file and validate its checksum.

For matching, predict phone time from each camera start using the saved offset. Accept a take and clip only when each has exactly one candidate within an inclusive three-second window and neither is assigned to another pair. Use exact parsed timestamp and take ID as stable retake sort keys. Write `index.csv` and an ordering report with residuals, unresolved items, and destination conflicts. Publish an apply-ready `order-plan.json` last, only for a fully resolved and collision-free batch, with exact source and destination basenames, the reference and CSV digests, and source identities. Clear any earlier apply-ready plan before generating another. The CSV is a view of the ordering, and apply takes its mappings from the published plan.

## Security, privacy, failure, and operational handling

- Keep PWA and CLI processing local. Validate schema version, IDs, timestamps, unique take IDs, part references, and CSV filenames. Use argument lists for process invocation and reject path traversal. A failed storage transaction or malformed export leaves the last valid state intact.
- The operator presses Record at each actual roll, copies the complete single-camera batch after the shoot, and uses that same folder for calibration, ordering, and apply. The first mark and first clip must represent the same take. Check the printed reference pair before ordering.
- Serialize the commands with an exclusive workspace lock. Before apply, revalidate the reference and CSV digests, confirm the planned source files are regular files with the recorded identities (device, inode, size, and mtime), and check every destination for duplicates and conflicts, including case-folded names. Use macOS `renameatx_np` with `RENAME_EXCL` through Python's standard-library `ctypes` for one atomic, no-overwrite rename per clip. Resolve validated basenames relative to the open source-directory descriptor. Apply and rollback both use this operation. If the platform or filesystem lacks support, fail with a clear error. If a target is occupied, preserve both entries, stop, and report the conflicting paths.
- Before the first move, publish a flushed recovery journal containing plan identity and every original name, destination, and source identity. The pending journal blocks new calibration, ordering, and apply. Flush progress before proceeding to the next file. After an interruption, `w_timecode_apply --rollback` checks the current names and identities under the same lock in reverse order. With only the original name and the expected identity, no move is needed. With only the destination name and the expected identity, rename it back atomically with no overwrite. If both names exist, even if they refer to the same file, preserve both and report the conflict. Also stop on unknown identities or missing media. These rules cover interruption after the rename but before journal progress is written. Keep the pending journal until all original names are restored or apply is marked complete. Record completion against the plan so it cannot be applied twice.
- Reject more than 99 takes for one part with a clear error to preserve the established two-digit retake suffix and lexical sort order.

## Ordered TDD implementation tasks

1. [ ] In film-GombaFlow, extend `apps/script-viewer/tests/storage.spec.cjs` test `preserves current state on reimport and serializes writes across pages` with numbered story take appends, a legacy topic, a retained ID, a removed ID, and reintroduction of that ID. Extend `apps/script-viewer/tests/viewer.spec.cjs` test `record parts and resume the offline library` in its existing numbered-story flow. Capture a retake, reload offline, keep the checkbox independent, and reimport a story with one recorded ID removed and another retained. Verify the excluded count and downloaded JSON, including complete Markdown order under filters and membership of every exported take key. Run the focused command in Automated validation and observe the new assertions fail. - TODO
2. [ ] Add transactional take storage, the red button and visible take list, and a separate JSON export to the existing PWA files. Re-run the focused browser tests and the repo test targets. Refactor only while green. - TODO
3. [ ] In film-gomba-scriptwriter, add `timecode_workflow/tests/test_calibrate.py` with `test_calibrate_selects_the_first_recorded_take_and_earliest_clip`, `test_calibrate_converts_drop_frame_timecode`, `test_calibrate_accepts_midnight_rollover_and_rejects_reset`, and `test_interrupted_recalibration_preserves_complete_previous_reference`. Use deterministic export and metadata fixtures, including out-of-order listings, ties, conflicting creation tags, and invalid drop-frame labels. Interrupt publication after writing the temporary file but before replacement and verify the old offset and snapshot are still readable together. Run the checkpoint 2 commands, observe focused failures before implementation, then implement the probe, validation, and calibration. Refactor while green and rerun validation. - TODO
4. [ ] Add `timecode_workflow/tests/test_order.py` with `test_dry_run_orders_inserted_parts_and_retakes_by_filename` and `test_unresolved_order_does_not_publish_an_apply_ready_plan`. Verify out-of-order IDs, filenames with spaces, chronological retakes, unchanged media, the inclusive confidence boundary, ambiguous candidates, fewer or more marks than clips, and destination conflicts. Assert that lexical filename order matches CSV row order and that unresolved input invalidates an earlier apply-ready plan. Run the focused checkpoint 3 command before implementing matching and dry-run. Document calibration and dry-run in `timecode_workflow/README.md`, refactor while green, and rerun checkpoint 3 validation. - TODO
5. [ ] Add `timecode_workflow/tests/test_apply.py` with `test_apply_revalidates_inputs_and_cannot_replay_completed_plan`, `test_destination_created_after_preflight_is_preserved`, `test_same_inode_destination_survives_apply_and_rollback`, and `test_interrupted_apply_rolls_back_original_filenames`. Inject interruption after the first atomic rename and before recording its journal progress. Verify that apply stays blocked until rollback restores original names and contents. In the collision case, create a second name for the source inode after preflight and verify that both commands preserve both names and report the conflict. Also verify that an occupied original name survives rollback and unsupported filesystems fail without moving media. Run the focused checkpoint 4 command before implementing apply and recovery. Update the CLI README with apply and rollback, refactor while green, rerun checkpoint 4 validation, and complete its camera smoke flow. - TODO

## Automated validation

- Film-GombaFlow, focused browser tests: `npm --prefix apps/script-viewer run test:e2e -- tests/storage.spec.cjs tests/viewer.spec.cjs -g 'preserves current state on reimport and serializes writes across pages|record parts and resume the offline library' --reporter=line`.
- Film-GombaFlow, PWA and root suite: `make test-pwa` and `make test`.
- Film-gomba-scriptwriter, checkpoint 2: `python3 -m pytest timecode_workflow/tests/test_calibrate.py -q`.
- Film-gomba-scriptwriter, checkpoint 3: `python3 -m pytest timecode_workflow/tests/test_order.py -q`.
- Film-gomba-scriptwriter, checkpoint 4: `python3 -m pytest timecode_workflow/tests/test_apply.py -q`.
- Film-gomba-scriptwriter, regressions at checkpoints 2–4: `python3 -m pytest timecode_workflow/tests/ tests/ -q`.

## Manual validation

- Checkpoint 4: Run `make pwa-start` from film-GombaFlow and open its configured mobile URL on the phone. Use a story with a later-numbered part inserted between two earlier IDs. Film the parts out of script order, record a retake, and export the take list.
- In the isolated directory containing test copies, run `w_timecode_calibrate --takes /path/to/recorded-takes.json`, confirm the printed pair, then run `w_timecode_order` and check the reported sequence. Run `w_timecode_apply` and check that the filenames sort in Markdown order with retakes in capture order.

## Rollout and rollback

Use the PWA export first, then the new CLI. Keep a copy of the original media until the applied result is accepted. Recover interrupted apply with `w_timecode_apply --rollback` from the source directory. To undo a completed batch, restore the original copies to a clean directory, using the completed journal to check the original names. To roll back the software, retain the portable export and switch to the earlier PWA build or remove the new CLI from PATH.

## Checkpoints

No API bump. The PWA uses a versioned local file export. The canonical plan and all checkpoint statuses live in film-GombaFlow. Each checkpoint follows `w-implement-preflight`, `w-implement`, `w-implement-review`, then one user commit in the owning repository. Use this plan as the explicit cross-repository reference for scriptwriter checkpoints, as in FEATURE-8. Review and commit only the files in the checkpoint's owning repository.

### Checkpoint 1 — Capture and export shot takes from the script viewer

Status: TODO

Repository: film-GombaFlow. Tasks 1–2. The PWA export is independently testable before CLI implementation.

Commit message:

```text
<FRONTEND> <FEATURE-9> Capture and export shot takes from the script viewer
```

#### Unreleased

Unreleased: none. This is a local PWA capture and export change with no VPS operator work.

### Checkpoint 2 — Calibrate camera timecode from the first recorded take

Status: TODO

Repository: film-gomba-scriptwriter. Task 3. Start after checkpoint 1 passes review and is committed. Calibration is independently testable without renaming media.

Commit message:

```text
<BACKEND> <FEATURE-9> Calibrate camera timecode from the first recorded take
```

#### Unreleased

Unreleased: none. The calibration command runs locally.

### Checkpoint 3 — Generate a script-ordered camera rename plan

Status: TODO

Repository: film-gomba-scriptwriter. Task 4. Start after checkpoint 2 passes review and is committed. This checkpoint publishes the report and dry-run plan, exercised with fixture media.

Commit message:

```text
<BACKEND> <FEATURE-9> Generate a script-ordered camera rename plan
```

#### Unreleased

Unreleased: none. The ordering command runs locally.

### Checkpoint 4 — Apply camera renames with recoverable journaling

Status: TODO

Repository: film-gomba-scriptwriter. Task 5 and the camera smoke flow. Start after checkpoint 3 passes review and is committed.

Commit message:

```text
<BACKEND> <FEATURE-9> Apply camera renames with recoverable journaling
```

#### Unreleased

Unreleased: none. Apply and recovery run locally.
