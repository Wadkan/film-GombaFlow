# FEATURE-8 — Show paired transitions in scriptwriter PWA stories

**Status:** PLANNED

## Goal and measurable outcome

Let a film-gomba-scriptwriter operator import a numbered story with a speech or motion transition pair into the GombaFlow PWA and see each transition beside its owning speech clip in recording order. Both pair members remain distinct from narration and simultaneous screen action; existing stories without transitions still open.

## Current repository evidence

- The sibling scriptwriter `rules/story_format.md` defines speech markers and motion `**Transition**` lines, and `skills/w_story_pwa_export.md` currently stops before writing a transition-bearing PWA export until reader support is verified. The existing Python exporter already emits the tags. The saved and freshly generated 25 ÉVE A HÓBAN exports both contain a speech END and a motion START in clip `002-004-005`.
- The shared `local-workflows/script-and-cut-workflows/gombaFlow/gomba-1-script-writer/templates/3-script-template.md` lists five tag types and has no transition field.
- `apps/script-viewer/core.js` rejects tags outside that list, validates the paired blocks, and already parses `freezWithMe` IDs and older files without a transition.
- `apps/script-viewer/viewer.js` renders narration, screen action, and notes. `apps/script-viewer/tests/core.test.cjs` uses a three-part-ID fixture; `apps/script-viewer/tests/viewer.spec.cjs` exercises the browser reader.
- The PWA test target is `make test-pwa`; the scriptwriter regression command is `python3 -m pytest tests/ -q`.

## Agreed decisions

- Allow at most one END and one START `<transition>` block per speech part. Either side may be absent, and the two sides may belong to different pairs and kinds. A transition gets no separate `script-id` or progress state.
- Accept the tag only for `storyType: freezWithMe`. Use `side="START"` or `side="END"` and `kind="speech"` or `kind="motion"`.
- Speech content is the exact nonspoken marker `⟦TRANSITION START⟧` or `⟦TRANSITION END⟧`. Motion requires `pair-id`, `type-id`, and the complete story-specific recording instruction as nonempty text. Neither kind includes the other's content or metadata.
- Transition blocks are always visible. END appears before the clip's narration and screen action, and START after both, even when narration is empty or hidden.
- Deliver and verify PWA support first; then update the scriptwriter export instructions and release their transition-specific stop condition.

## MVP in scope

- [ ] Define the optional transition tag and its exact two variants in the shared PWA template. - TODO
- [ ] Parse and validate the tag on its owning `freezWithMe` part and render it as a distinct, always-visible block in recording order. - TODO
- [ ] Verify the existing exporter’s mapping and enable it in the approved workflow after reader verification, retaining placeholder and approval gates. - TODO
- [ ] Prove speech and motion START/END pairs and transition-free imports in parser and browser tests. - TODO

## Explicitly out of scope

- Reading `TRANSITION_TYPES.csv` in the PWA, adding a new clip or part ID for a transition, changing GombaFlow story behavior, adding a transition visibility preference, or changing story authoring and pair-approval rules.

## Acceptance criteria

- A `freezWithMe` speech part may have zero, one, or two `<transition>` blocks, with at most one per side. Speech form: `<transition side="START" kind="speech">⟦TRANSITION START⟧</transition>` and the corresponding END form. The body must match its side. No motion identifiers or motion instruction are present on speech form.
- Motion form: `<transition side="START" kind="motion" pair-id="PT02" type-id="FWM001">Complete recording instruction</transition>` and the corresponding END form. Both sides preserve the same pair and type IDs from the approved story. Each side preserves its own complete, concrete instruction; the PWA does not resolve an ID through a catalog.
- The tag belongs to the existing speech clip. In the export, an END tag is placed before that clip's `<narration>` block and a START tag after its `<screen-action>` block. The viewer shows END before the clip's narration and screen action, and START after both, in separate labeled blocks even when narration is empty or hidden. Motion shows both IDs and the complete decoded text. Speech is labeled as a speech transition and shows its marker.
- The transition body never enters `<narration>` or `<screen-action>`; a motion instruction never replaces the source **Akció**. The existing screen action remains intact.
- The parser rejects a transition on a `gombaFlow` file; malformed, empty, inconsistent-side, or unknown-kind transition blocks; multiple blocks with the same side on a part; and missing motion metadata. Existing transition-free tagged scripts still parse and display without a transition block.
- Unresolved placeholders still stop export before the PWA file is written. An existing export is preserved on failure. The transition-specific stop condition is removed only after the template, parser, and viewer tests pass.

## Architecture and state ownership

The numbered scriptwriter Markdown remains the authority for speech, marker placement, motion IDs, and concrete instructions. Transition blocks share the owning speech part's XML code fence. `core.js` decodes them into optional before and after transition objects on the parsed part; `viewer.js` renders each independently. Existing IndexedDB topic and progress records continue to identify only the speech clip by its current ID. No backend, network API, schema version, or API-contract bump is needed.

## Security, privacy, failure, and operational handling

Validate allowed attributes, side, kind, body, and duplicate tags before import state is written. Decode XML entities once in the parser and use the viewer's HTML escaping for marker, IDs, and instruction text. Reject invalid files without replacing the saved topic. The scriptwriter keeps its approval, source-change, placeholder, and atomic export checks; a stopped export preserves any prior PWA file. No VPS operator task is introduced.

## Ordered TDD implementation tasks

1. [ ] In film-GombaFlow, extend `apps/script-viewer/tests/core.test.cjs` with `parses speech and motion transition pairs on their owning scriptwriter parts` and `rejects invalid transition blocks while preserving transition-free scripts`. Build paired START/END fixture variants from `tests/fixtures/001-scriptwriter.md` or a small dedicated fixture; include the exported speech END plus motion START on the same part and reject a repeated side. Assert parsed side, kind, IDs, full decoded text, unchanged narration and screen action, no extra part, legacy import, and invalid forms. Run `node --test apps/script-viewer/tests/core.test.cjs` to see the new cases fail. - TODO
2. [ ] Extend the existing browser spec `apps/script-viewer/tests/viewer.spec.cjs` with `shows speech and motion transitions in recording order`. Import paired variants through the existing viewer flow and verify both blocks render on a single part, with END before its narration and screen action and START after both. Repeat the order check with hidden narration and with empty narration plus nonempty screen action. Verify both motion IDs, full instruction text, and no block for the old fixture. Run `npm --prefix apps/script-viewer run test:e2e -- tests/viewer.spec.cjs -g 'shows speech and motion transitions in recording order' --reporter=line` to see the new case fail. - TODO
3. [ ] Add the exact tag contract and `freezWithMe` restriction to the shared template. Extend `apps/script-viewer/core.js` structural validation and parsing, then `apps/script-viewer/viewer.js` and optionally `viewer.css` for the distinct block. Keep existing progress and preferences compatible, then run the focused commands and `make test-pwa`. - TODO
4. [ ] In film-gomba-scriptwriter, after checkpoint 1 is approved and committed, keep the existing Python exporter. Document the verified tag contract in `rules/story_format.md` and update the transition-support checks in steps 1 and 4 of `skills/w_story_pwa_export.md` to allow it. Preserve the approval, placeholder, source-change, existing-export, and atomic-write safeguards. Run the checkpoint 2 manual validation and `python3 -m pytest tests/ -q`. - TODO

## Automated validation

- Checkpoint 1, from film-GombaFlow: `node --test apps/script-viewer/tests/core.test.cjs`; `npm --prefix apps/script-viewer run test:e2e -- tests/viewer.spec.cjs -g 'shows speech and motion transitions in recording order' --reporter=line`; `make test-pwa`.
- Checkpoint 2, from film-gomba-scriptwriter: `python3 -m pytest tests/ -q`. The export skill is chat-operated and has no CLI entrypoint, so the operator check below verifies a generated artifact through the PWA.

## Manual validation

- Checkpoint 1: from film-GombaFlow, start the PWA with `make pwa-start` and import both existing `pwa_exports/20261208_25_eve_a_hoban.md` and `pwa_exports/20261209_barista_kave_hobol.md` from film-gomba-scriptwriter in the PWA. Verify that clip `002-004-005` shows the speech END and motion START in order, even with narration hidden, and that Barista clips `003-001-001` and `003-001-002` show START after and END before their respective screen actions despite empty narration, with both IDs and full motion instructions.
- Checkpoint 2: in an isolated film-gomba-scriptwriter checkout, run the approved export workflow for `stories/20261208_25_eve_a_hoban.md`. Import the regenerated Markdown in the PWA and repeat the two-sided clip check. Verify that narration and screen action match the source, progress still uses the original clip ID, and both transition blocks retain their order. Save a copy of the successful export, replace both fields of motion pair `PT04` in the isolated story with the unresolved placeholder `[[PT04|MOTION|FWM004]]`, and retry the export. Verify it stops and use `cmp` to confirm that the previous export is byte-identical to the saved copy.

## Rollout and rollback

Deploy or use the PWA reader checkpoint before enabling transition exports. Existing transition-free files remain valid. Rolling back scriptwriter instructions affects future exports only; rolling back the reader requires withholding new transition-bearing files until a compatible reader is restored. Existing progress stays keyed to speech part IDs.

## Checkpoints

No API bump. This changes local tagged Markdown and PWA rendering only. Film-GombaFlow owns this plan and both checkpoint statuses. Each checkpoint follows `w-implement-preflight`, `w-implement`, `w-implement-review`, then one user commit after review PASS. The scriptwriter checkpoint uses the GombaFlow plan as its manual cross-repository reference because plan lookup is local to the target repository.

### Checkpoint 1 — Show paired transitions in scriptwriter PWA stories

Status: TODO

Repository: film-GombaFlow. Tasks 1–3. Existing transition-free imports continue to work after this checkpoint.

Commit message:

```text
<FRONTEND> <FEATURE-8> Show paired transitions in scriptwriter PWA stories
```

#### Unreleased

Unreleased: none. This local PWA reader change needs no VPS operator work.

### Checkpoint 2 — Export paired transitions in the shared PWA format

Status: TODO

Repository: film-gomba-scriptwriter. Task 4 and its manual validation. Start only after checkpoint 1 passes review and is committed. Review only the scriptwriter changes against this plan; record checkpoint status in film-GombaFlow and have the user commit only the reviewed scriptwriter files there.

Commit message:

```text
<DOCS> <FEATURE-8> Export paired transitions in the shared PWA format
```

#### Unreleased

Unreleased: none. The local scriptwriter export instructions need no VPS operator work.
