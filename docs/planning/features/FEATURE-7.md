# FEATURE-7 — Read scriptwriter stories in the GombaFlow PWA

**Status:** DONE

## Goal and measurable outcome

Open a newly numbered film-gomba-scriptwriter story directly in the GombaFlow PWA and use the same reading, filtering, and offline progress controls as with an existing GombaFlow script. The operator can distinguish talking head from on-location speech and read the complete three-part identifier as the recording cue.

## Current repository evidence

- In film-GombaFlow, `apps/script-viewer/core.js` parses the tagged Markdown. It currently requires numeric part IDs, a magic word and a location, and accepts three clip types.
- `apps/script-viewer/viewer.js` converts saved and clicked IDs to numbers. `storage.js` and `progress.js` validate stored and exchanged IDs as positive integer strings.
- The shared tag names already appear in `local-workflows/script-and-cut-workflows/gombaFlow/gomba-1-script-writer/templates/3-script-template.md`.
- In the sibling film-gomba-scriptwriter checkout, `rules/story_format.md` defines the current plain layout and `skills/w_story_generate.md` writes a draft with placeholders. It assigns identifiers only after the user approves the saved version and explicitly requests numbering. `rules/story_filename_id.md` owns the identifier shape.

## Agreed decisions

- Use one tagged Markdown structure with a `storyType` header field and a separate persisted `storyType` field. The values are `gombaFlow` for integer IDs and `freezWithMe` for three-part string IDs. Treat existing tagged files and saved topics without this field as `gombaFlow`.
- Keep the story content, order, existing story Markdown destination, and separate numbering step. Change only the scriptwriter's output markup and its numbering instructions.
- Use `on-location speech` as the `clip-type` value for helyszíni beszéd in three-part files. Keep `talking head` and `b-roll` for their existing meanings.

## MVP in scope

- [x] Read and store both story types through the existing reader and offline progress features. - DONE
- [x] Make the scriptwriter produce the tagged story directly, using the existing identifiers and text. - DONE

## Explicitly out of scope

- Cutting and transcription skills, video-index and filename changes, adding story-index access to the PWA, backfilling existing untagged stories, conversion exports, and new reader controls.

## Acceptance criteria

- The GombaFlow template declares `- storyType: gombaFlow`. These files keep numeric IDs, the existing magic-word cue, required locations, and existing clip types. Existing tagged GombaFlow files without `storyType` still open with their saved progress.
- A scriptwriter document declares `- storyType: freezWithMe`, uses its existing three-digit story number as `Témaazonosító`, and uses its title as `Alapértelmezett timeline`. Each `script-id` matches `[0-9]{3}-[0-9]{3}-[0-9]{3}`, is unique in the file, and is preserved as written including leading zeroes. The `spoken-cue` equals that ID. The magic word and location can be omitted. With no location, the view omits the location detail and filter entry for that part.
- Reject unknown or duplicate `storyType` fields and IDs that conflict with the selected type before any library write. Mixed ID formats reject the entire import.
- Two files of different types with topic ID `001` reopen separately with their own reading positions and checkmarks, including after offline reload. Search, result selection, navigation and checkmark exchange use the full part ID. Checkmark imports are scoped to the matching story type and topic, and existing GombaFlow checkmark JSON still works.
- Talking head and on-location speech are distinct display and filter values. The narration and actions retain their original wording. B-roll descriptions appear in `<screen-action>`. Talking-head and on-location sentences appear in `<narration>`, with the existing on-location action in `<screen-action>`. Required content tags may be empty when the source has no corresponding text.
- The draft uses paired tags and placeholders. Upon explicit numbering of the approved version, each existing part ID fills both `script-id` and `<spoken-cue>` and the chapter number fills its heading placeholder. One story Markdown file serves both workflow and viewer.

## Architecture and state ownership

Read the topic and story type only from the imported Markdown. Keep existing GombaFlow topic keys and records in the current IndexedDB topic map. Use one optional, separate map for `freezWithMe` topics keyed by their topic ID, and use the pair of story type and topic ID to identify a topic in the reader. Persist `storyType` as a separate field on saved topics and keep the last opened `freezWithMe` topic reference separate from the legacy GombaFlow reference. Store three-part part IDs as strings. Keep existing GombaFlow checkmark JSON compatible and include `storyType: freezWithMe` in the new type's exports. Document both types once in the GombaFlow template. The scriptwriter rules refer to it for shared structure and to `rules/story_filename_id.md` for numbering.

## Security, privacy, failure, and operational handling

Keep the existing local import, HTML escaping, validation-before-save and transactional writes. Invalid type or part data leaves saved state intact. Checkmark imports validate the story type, topic and current part IDs before merging.

## Ordered TDD implementation tasks

1. [x] In film-GombaFlow, add **parses a tagged scriptwriter story with three-part identifiers** and **rejects mixed identifier formats** to `apps/script-viewer/tests/core.test.cjs`. Cover both story types, the legacy default, invalid or repeated type fields, missing location, leading zeroes, and invalid IDs or cues. Extend **validates exchange identity, schema, timestamp and every supplied part value before merge** in `apps/script-viewer/tests/progress.test.cjs` for same-topic cross-type rejection and full three-part IDs. Run `node --test apps/script-viewer/tests/core.test.cjs apps/script-viewer/tests/progress.test.cjs` before implementation. - DONE
2. [x] Extend `apps/script-viewer/tests/viewer.spec.cjs` scenarios **record parts and resume the offline library** and **exchange recording checkmarks through JSON files**. Import both types with topic ID `001`, select and check different parts, reload offline, and reopen each topic to verify its own reading position and checks. Exercise type-aware checkmark exchange and the existing GombaFlow JSON. Run the focused browser command below before implementation. - DONE
3. [x] Update the parser and the existing viewer, import, storage and progress paths in `apps/script-viewer/`. Add the `storyType` field and its two variants to the shared script template. Refactor only while green, then rerun the focused checks and `make test-pwa`. - DONE
4. [x] In film-gomba-scriptwriter, prepare the generation-and-parse acceptance check below using the approved viewer before changing the workflow. Run it on output from the current flow to confirm the format gap. - DONE
5. [x] Update `rules/story_format.md` and `skills/w_story_generate.md` to emit `storyType: freezWithMe` and use the shared template for headings and tags. Preserve the existing text, ordering and approval steps. Keep the current chapter and part number sequence and replace the numbering placeholders only when requested. Rerun the generation-and-parse check. - DONE

## Automated validation

- Checkpoint 1, from film-GombaFlow: `node --test apps/script-viewer/tests/core.test.cjs apps/script-viewer/tests/progress.test.cjs`, `npm --prefix apps/script-viewer run test:e2e -- tests/viewer.spec.cjs -g 'record parts and resume the offline library|exchange recording checkmarks through JSON files' --reporter=line`, and `make test-pwa`.
- Checkpoint 2 changes agent instructions only. Apply the runtime parser to generated output as described below. Keep the existing film-gomba-scriptwriter regression suite green with `python -m pytest tests/ -q`. Test generated behavior without asserting on skill or documentation prose.

## Manual validation

- Checkpoint 2: in an isolated film-gomba-scriptwriter checkout, invoke `w_story_generate` in chat for a short new story with talking head, on-location speech and B-roll. Approve the saved story, confirm it still has placeholders, then explicitly request numbering. From film-GombaFlow, run `node -e 'const fs = require("node:fs"); const { parseScript } = require("./apps/script-viewer/core.js"); console.log(JSON.stringify(parseScript(fs.readFileSync(process.argv[1], "utf8")), null, 2));' /path/to/numbered-story.md`. Verify parser success, distinct clip types, full cues, original text and order. The chat-operated approval step has no CLI entrypoint.

## Rollout and rollback

Release the reader before enabling the scriptwriter output. A reader rollback on the same origin continues to use the existing GombaFlow topic map. Leave the separate `freezWithMe` data in IndexedDB for reopening with a compatible build. Reverting the scriptwriter instructions affects subsequent story generation.

## Checkpoints

No API bump. This changes local Markdown and adds optional IndexedDB state fields. Film-GombaFlow owns the canonical plan and both checkpoint statuses.

### Checkpoint 1 — Read tagged scripts with three-part identifiers

Status: APPROVED (review PASS)

Repository: film-GombaFlow. Tasks 1–3. This checkpoint works with existing scripts and a representative tagged three-part file before the writer changes.

Sequence: `w-implement-preflight`, `w-implement`, `w-implement-review`, then user commit in film-GombaFlow.

Commit message:

```text
<FRONTEND> <FEATURE-7> Read tagged scripts with three-part identifiers
```

#### Unreleased

Unreleased: none. The local PWA reader needs no VPS work.

### Checkpoint 2 — Generate scriptwriter stories in the shared tagged format

Status: APPROVED (review PASS)

Repository: film-gomba-scriptwriter. Tasks 4–5. After checkpoint 1 passes review, use this plan from the film-GombaFlow checkout and perform tasks 4–5 in the sibling checkout. Review its diff and validation against this plan, record the result here, and have the user commit only the reviewed scriptwriter files in that repository. Use this manual cross-repository sequence because W-flow's registered-plan lookup is local to the target repository.

Commit message:

```text
<DOCS> <FEATURE-7> Generate scriptwriter stories in the shared tagged format
```

#### Unreleased

Unreleased: none. Local scriptwriter instructions need no VPS work.
