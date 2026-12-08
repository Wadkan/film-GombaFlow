# FEATURE-8 — Show paired transitions in scriptwriter PWA stories

**Status:** PLANNED

## Goal and measurable outcome

Let a film-gomba-scriptwriter operator import a numbered story with a speech or motion transition pair into the GombaFlow PWA and see each transition beside its owning speech clip in recording order. Both pair members remain distinct from narration and simultaneous screen action; existing stories without transitions still open.

## Current repository evidence

- The sibling scriptwriter `rules/story_format.md` defines speech markers and motion `**Transition**` lines, and `skills/w_story_pwa_export.md` currently stops before writing a transition-bearing PWA export until reader support is verified.
- The shared `local-workflows/script-and-cut-workflows/gombaFlow/gomba-1-script-writer/templates/3-script-template.md` lists five tag types and has no transition field.
- `apps/script-viewer/core.js` rejects tags outside that list, validates the paired blocks, and already parses `freezWithMe` IDs and older files without a transition.
- `apps/script-viewer/viewer.js` renders narration, screen action, and notes. `apps/script-viewer/tests/core.test.cjs` uses a three-part-ID fixture; `apps/script-viewer/tests/viewer.spec.cjs` exercises the browser reader.
- The PWA test target is `make test-pwa`; the scriptwriter regression command is `python3 -m pytest tests/ -q`.

## Agreed decisions

- Use one optional, paired `<transition>` block on a speech part only. A part without a transition omits the tag. A transition gets no separate `script-id` or progress state.
- Accept the tag only for `storyType: freezWithMe`. Use `side="START"` or `side="END"` and `kind="speech"` or `kind="motion"`.
- Speech content is the exact nonspoken marker `⟦TRANSITION START⟧` or `⟦TRANSITION END⟧`. Motion requires `pair-id`, `type-id`, and the complete story-specific recording instruction as nonempty text. Neither kind includes the other's content or metadata.
- The transition block is always visible. END appears before narration and START after narration, regardless of the narration visibility setting.
- Deliver and verify PWA support first; then update the scriptwriter export instructions and release their transition-specific stop condition.

## MVP in scope

- [ ] Define the optional transition tag and its exact two variants in the shared PWA template. - TODO
- [ ] Parse and validate the tag on its owning `freezWithMe` part and render it as a distinct, always-visible block in recording order. - TODO
- [ ] Map approved scriptwriter speech markers and motion fields to the tag, retaining placeholder and approval gates. - TODO
- [ ] Prove speech and motion START/END pairs and transition-free imports in parser and browser tests. - TODO

## Explicitly out of scope

- Reading `TRANSITION_TYPES.csv` in the PWA, adding a new clip or part ID for a transition, changing GombaFlow story behavior, adding a transition visibility preference, or changing story authoring and pair-approval rules.

## Acceptance criteria

- A `freezWithMe` speech part may have zero or one `<transition>` block. Speech form: `<transition side="START" kind="speech">⟦TRANSITION START⟧</transition>` and the corresponding END form. The body must match its side. No motion identifiers or motion instruction are present on speech form.
- Motion form: `<transition side="START" kind="motion" pair-id="PT02" type-id="FWM001">Complete recording instruction</transition>` and the corresponding END form. Both sides preserve the same pair and type IDs from the approved story. Each side preserves its own complete, concrete instruction; the PWA does not resolve an ID through a catalog.
- The tag belongs to the existing speech clip. In the export, an END tag is placed before that clip's `<narration>` block and a START tag after it. The viewer shows END before speech and START after speech in a separate labeled transition block, even if narration is hidden. Motion shows both IDs and the complete decoded text. Speech is labeled as a speech transition and shows its marker.
- The transition body never enters `<narration>` or `<screen-action>`; a motion instruction never replaces the source **Akció**. The existing screen action remains intact.
- The parser rejects a transition on a `gombaFlow` file; malformed, duplicated, empty, inconsistent-side, or unknown-kind transition blocks; and missing motion metadata. Existing transition-free tagged scripts still parse and display without a transition block.
- Unresolved placeholders still stop export before the PWA file is written. An existing export is preserved on failure. The transition-specific stop condition is removed only after the template, parser, and viewer tests pass.

## Architecture and state ownership

The numbered scriptwriter Markdown remains the authority for speech, marker placement, motion IDs, and concrete instructions. Its PWA export holds an optional transition block in the same XML code fence and under the same `agent-cue` part as the owning speech. `core.js` decodes that block into one optional transition object on the parsed part; `viewer.js` renders it. Existing IndexedDB topic and progress records continue to identify only the speech clip by its current ID. No backend, network API, schema version, or API-contract bump is needed.

## Security, privacy, failure, and operational handling

Validate allowed attributes, side, kind, body, and duplicate tags before import state is written. Decode XML entities once in the parser and use the viewer's HTML escaping for marker, IDs, and instruction text. Reject invalid files without replacing the saved topic. The scriptwriter keeps its approval, source-change, placeholder, and atomic export checks; a stopped export preserves any prior PWA file. No VPS operator task is introduced.

## Ordered TDD implementation tasks

1. [ ] In film-GombaFlow, extend `apps/script-viewer/tests/core.test.cjs` with `parses speech and motion transition pairs on their owning scriptwriter parts` and `rejects invalid transition blocks while preserving transition-free scripts`. Build paired START/END fixture variants from `tests/fixtures/001-scriptwriter.md` or a small dedicated fixture; assert parsed side, kind, IDs, full decoded text, unchanged narration and screen action, no extra part, legacy import, and invalid forms. Run `node --test apps/script-viewer/tests/core.test.cjs` to see the new cases fail. - TODO
2. [ ] Extend the existing browser spec `apps/script-viewer/tests/viewer.spec.cjs` with `shows speech and motion transitions in recording order`. Import paired variants through the existing viewer flow, verify END before narration and START after it, both motion IDs and full instruction, always-visible behavior when narration is hidden, and no block for the old fixture. Run `npm --prefix apps/script-viewer run test:e2e -- tests/viewer.spec.cjs -g 'shows speech and motion transitions in recording order' --reporter=line` to see the new case fail. - TODO
3. [ ] Add the exact tag contract and `freezWithMe` restriction to the shared template. Extend `apps/script-viewer/core.js` structural validation and parsing, then `apps/script-viewer/viewer.js` and optionally `viewer.css` for the distinct block. Keep existing progress and preferences compatible. Refactor only while tests stay green, then run the focused commands and `make test-pwa`. - TODO
4. [ ] In film-gomba-scriptwriter, first run the checkpoint 2 manual validation below on an isolated approved story and record that the current export stops or lacks the required parsed transition objects. Then update `skills/w_story_pwa_export.md` and the numbered-export section of `rules/story_format.md` to map the speech markers and motion `**Transition**` lines to the exact tag shapes and source-side placement, keeping narration and screen action separate. After checkpoint 1 is approved and committed, update both transition-support checks in export steps 1 and 4 to allow the verified format; preserve the approval, placeholder, source-change, existing-export, and atomic-write safeguards. Repeat the manual validation, run `python3 -m pytest tests/ -q`, and do not add tests that assert wording in Markdown or skills. - TODO

## Automated validation

- Checkpoint 1, from film-GombaFlow: `node --test apps/script-viewer/tests/core.test.cjs`; `npm --prefix apps/script-viewer run test:e2e -- tests/viewer.spec.cjs -g 'shows speech and motion transitions in recording order' --reporter=line`; `make test-pwa`.
- Checkpoint 2, from film-gomba-scriptwriter: `python3 -m pytest tests/ -q`. The export skill is chat-operated and has no CLI entrypoint, so the operator check below verifies a generated artifact through the PWA parser.

## Manual validation

- Checkpoint 2: before and after the instruction edits, attempt export in an isolated scriptwriter story workflow with all existing approval gates satisfied and one approved speech pair and motion pair. From film-GombaFlow run `node -e 'const fs=require("node:fs"); const {parseScript}=require("./apps/script-viewer/core.js"); const p=parseScript(fs.readFileSync(process.argv[1],"utf8")); console.log(JSON.stringify(p.parts.map(({id,narration,screenAction,transition})=>({id,narration,screenAction,transition})),null,2));' /path/to/pwa_exports/story.md` if an export was written. Before the edits, confirm that no compliant export exists: the skill stops or the parsed output lacks the required transition objects. After the edits, check both sides, unchanged narration/action, complete motion text, and no extra part. Confirm a stopped attempt leaves any prior export unchanged. The chat-operated export approval has no CLI command.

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
