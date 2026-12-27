const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { filterParts, navigateMatches, parseScript, ScriptFormatError } = require('../core.js');

const root = path.resolve(__dirname, '../../..');
const sample = fs.readFileSync(path.join(root, 'local-workflows/script-and-cut-workflows/gombaFlow/projects/2-unlimited-claude-code-for/3-script.md'), 'utf8');
const legacy = fs.readFileSync(path.join(root, 'local-workflows/script-and-cut-workflows/gombaFlow/projects/1-postgresql-hybrid-search-course/3-script.md'), 'utf8');
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/999-viewer-fixture.md'), 'utf8');

const byId = (parts, id) => parts.find(part => part.id === id);

test('parses all 16 parts and metadata from the current tagged script', () => {
  const parsed = parseScript(sample);
  assert.equal(parsed.topicId, '2-unlimited-claude-code-for');
  assert.equal(parsed.timeline, 'Claude Code limitbe futott? Próbáld helyi modellel');
  assert.equal(parsed.parts.length, 16);
  assert.deepEqual(parsed.parts.map(part => part.id), Array.from({ length: 16 }, (_, index) => index + 1));
  assert.ok(parsed.parts.every(part => part.spokenCue.includes(`script ${part.id} serpenyő`)));
  assert.deepEqual([...new Set(parsed.parts.map(part => part.clipType))].sort(), ['b-roll', 'talking head']);
  assert.deepEqual([...new Set(parsed.parts.map(part => part.location))].sort(), ['A', 'B', 'C']);
  assert.match(byId(parsed.parts, 8).screenAction, /ollama run gomba-gemma/);
  assert.match(byId(parsed.parts, 8).screenAction, /```text[\s\S]*PARAMETER num_ctx 32768[\s\S]*```/);
});

test('keeps chapter notes, nested code fences, required locations, and decodes XML entities once', () => {
  const parsed = parseScript(fixture);
  assert.equal(parsed.parts.length, 3);
  assert.equal(byId(parsed.parts, 401).chapter, 'A — Első fejezet');
  assert.deepEqual(byId(parsed.parts, 401).chapterNotes, ['A fejezet közös megjegyzése.']);
  assert.match(byId(parsed.parts, 401).screenAction, /````javascript[\s\S]*const greeting = "hello";[\s\S]*````/);
  assert.equal(byId(parsed.parts, 401).narration, 'Alma & <körte> a narrációban.');
  assert.equal(byId(parsed.parts, 402).location, 'B');
  assert.equal(byId(parsed.parts, 403).chapter, 'B — Második fejezet');
  assert.equal(byId(parsed.parts, 403).clipType, 'animation');
});

test('rejects duplicate IDs, mismatched spoken cues, malformed blocks, and unknown tags', () => {
  assert.throws(() => parseScript(fixture.replace('script-id="402"', 'script-id="401"')), ScriptFormatError);
  assert.throws(() => parseScript(fixture.replace('script 401 próba', 'script 999 próba')), /spoken-cue.*401/i);
  assert.throws(() => parseScript(fixture.replace('</screen-action>', '')), /screen-action/i);
  assert.throws(() => parseScript(fixture.replace('A második képernyőművelet.', '<unknown-tag>adat</unknown-tag>')), /unknown.*tag/i);
});

test('rejects clip types outside the recording dictionary', () => {
  assert.throws(() => parseScript(fixture.replace('clip-type="talking head"', 'clip-type="teleport"')), /clip-type.*teleport/i);
});

test('rejects missing or blank locations on a recordable part', () => {
  assert.throws(() => parseScript(fixture.replace(' location="B"', '')), /location.*(required|missing)/i);
  assert.throws(() => parseScript(fixture.replace('location="B"', 'location="  "')), /location.*(required|nonempty)/i);
});

test('rejects an unclosed production-note block with its part ID', () => {
  const malformed = fixture.replace('A rész saját gyártási megjegyzése.\n</production-note>', 'A rész saját gyártási megjegyzése.');
  assert.throws(() => parseScript(malformed), error => error instanceof ScriptFormatError && /part 401.*production-note/i.test(error.message));
});

test('rejects an unmatched structural closing tag with its part ID', () => {
  const malformed = fixture.replace('</narration>\n\n<screen-action>', '</narration>\n</narration>\n\n<screen-action>');
  assert.throws(() => parseScript(malformed), error => error instanceof ScriptFormatError && /part 401.*narration/i.test(error.message));
});

test('preserves a section-looking heading inside a nested code fence', () => {
  const withHeading = fixture.replace('const greeting = "hello";', '## Example code heading\nconst greeting = "hello";');
  const parsed = parseScript(withHeading);
  assert.deepEqual(parsed.parts.map(part => part.id), [401, 402, 403]);
  assert.match(byId(parsed.parts, 401).screenAction, /## Example code heading\nconst greeting/);
});

test('rejects the untouched legacy untagged script', () => {
  assert.throws(() => parseScript(legacy), error => error instanceof ScriptFormatError && /tagged|metadata|format/i.test(error.message));
});

test('combines chapter, clip, location, and status filters with narration-only search', () => {
  const parsed = parseScript(fixture);
  const recorded = new Set([401]);
  const matches = filterParts(parsed.parts, {
    chapter: 'A — Első fejezet', clipType: 'talking head', location: 'A', status: 'recorded', recorded,
  });
  assert.deepEqual(matches.map(part => part.id), [401]);
  assert.deepEqual(filterParts(parsed.parts, { search: 'SCREENONLY' }), []);
  assert.deepEqual(filterParts(parsed.parts, { search: 'második rész' }).map(part => part.id), [402]);
  assert.deepEqual(filterParts(parsed.parts, { location: 'B' }).map(part => part.id), [402]);
});

test('navigates in document order without wrapping at either boundary', () => {
  const parsed = parseScript(fixture);
  const matches = [byId(parsed.parts, 401), byId(parsed.parts, 403)];
  assert.equal(navigateMatches(matches, 401, 1).id, 403);
  assert.equal(navigateMatches(matches, 403, 1), null);
  assert.equal(navigateMatches(matches, 401, -1), null);
  assert.equal(navigateMatches(matches, 999, 1).id, 401);
});

const writer = fs.readFileSync(path.join(__dirname, 'fixtures/001-scriptwriter.md'), 'utf8');
test('parses a tagged scriptwriter story with three-part identifiers', () => {
  const parsed = parseScript(writer);
  assert.equal(parsed.storyType, 'freezWithMe');
  assert.equal(parsed.topicId, '001');
  assert.deepEqual(parsed.parts.map(p => p.id), ['001-001-001', '001-001-002', '001-001-003']);
  assert.ok(parsed.parts.every(p => p.id === p.spokenCue && p.location === ''));
  assert.equal(parsed.parts[1].clipType, 'on-location speech');
  assert.equal(parsed.parts[2].narration, '');
  assert.equal(parsed.parts[0].screenAction, '');
  assert.equal(navigateMatches(parsed.parts, '001-001-001', 1).id, '001-001-002');
  assert.equal(parseScript(fixture).storyType, 'gombaFlow');
  assert.equal(parseScript('- storyType: gombaFlow\n' + fixture).storyType, 'gombaFlow');
  for (const value of ['unknown', '']) assert.throws(() => parseScript(writer.replace('freezWithMe', value)), /storyType/);
  assert.throws(() => parseScript('- storyType: freezWithMe\n' + writer), /storyType/);
  assert.throws(() => parseScript(writer.replace('<spoken-cue>001-001-001', '<spoken-cue>001-001-002')), /spoken-cue/);
  assert.throws(() => parseScript(writer.replaceAll('001-001-002', '001-001-001')), /Duplicate/);
  assert.throws(() => parseScript(writer.replace('001-001-001', '01-001-001')), /script-id/);
  assert.throws(() => parseScript(writer.replace('talking head', 'animation')), /clip-type/);
});
test('rejects mixed identifier formats', () => {
  assert.throws(() => parseScript(writer.replace('script-id="001-001-002"', 'script-id="2"')), /script-id/);
  assert.throws(() => parseScript(fixture.replace('script-id="401"', 'script-id="001-001-001"')), /script-id/);
});

test('parses speech and motion transition pairs on their owning scriptwriter parts', () => {
  const withTransitions = writer.replace(
    '<narration>Eredeti mondat 2</narration>\n<screen-action>Eredeti mozdulat</screen-action>',
    '<narration>Eredeti <transition side="END" kind="speech">⟦TRANSITION END⟧</transition>mondat 2</narration>\n<screen-action>Eredeti mozdulat</screen-action>\n<transition side="START" kind="motion" pair-id="PT02" type-id="FWM001">Vedd fel teljesen &amp; pontosan.</transition>',
  ).replace(
    '<narration>Eredeti mondat 1</narration>',
    '<narration>Eredeti mondat 1<transition side="START" kind="speech">⟦TRANSITION START⟧</transition></narration>',
  ).replace(
    '<narration></narration>',
    '<transition side="END" kind="motion" pair-id="PT02" type-id="FWM001">Záró felvétel &lt;jellel&gt;.</transition>\n<narration></narration>',
  );
  const parsed = parseScript(withTransitions);
  const part = byId(parsed.parts, '001-001-002');
  assert.deepEqual(parsed.parts.map(({ id }) => id), ['001-001-001', '001-001-002', '001-001-003']);
  const first = byId(parsed.parts, '001-001-001');
  const last = byId(parsed.parts, '001-001-003');
  assert.deepEqual(first.transitionStart, { side: 'START', kind: 'speech', text: '⟦TRANSITION START⟧' });
  assert.equal(first.transitionEnd, undefined);
  assert.equal(first.narration, 'Eredeti mondat 1');
  assert.deepEqual(part.transitionEnd, { side: 'END', kind: 'speech', text: '⟦TRANSITION END⟧' });
  assert.deepEqual(part.transitionStart, { side: 'START', kind: 'motion', pairId: 'PT02', typeId: 'FWM001', text: 'Vedd fel teljesen & pontosan.' });
  assert.equal(part.narration, 'Eredeti mondat 2');
  assert.equal(part.screenAction, 'Eredeti mozdulat');
  assert.deepEqual(last.transitionEnd, { side: 'END', kind: 'motion', pairId: 'PT02', typeId: 'FWM001', text: 'Záró felvétel <jellel>.' });
  assert.equal(last.transitionStart, undefined);
  assert.equal(last.narration, '');
  assert.equal(last.screenAction, 'Eredeti mozdulat');
  assert.equal(byId(parseScript(writer).parts, '001-001-002').transitionStart, undefined);
});

test('parses a transition on an existing gombaFlow part', () => {
  const withTransition = fixture.replace(
    '<narration>\nA második rész csak a narrációban kereshető.',
    '<narration><transition side="END" kind="speech">⟦TRANSITION END⟧</transition>\nA második rész csak a narrációban kereshető.',
  );
  const parsed = parseScript(withTransition);
  assert.equal(parsed.storyType, 'gombaFlow');
  assert.deepEqual(byId(parsed.parts, 402).transitionEnd, { side: 'END', kind: 'speech', text: '⟦TRANSITION END⟧' });
});

test('rejects invalid transition blocks while preserving transition-free scripts', () => {
  const add = transition => transition.includes('kind="speech"')
    ? writer.replace('<narration>Eredeti mondat 2', `<narration>${transition}Eredeti mondat 2`)
    : writer.replace('<narration>Eredeti mondat 2', `${transition}\n<narration>Eredeti mondat 2`);
  const motion = '<transition side="START" kind="motion" pair-id="PT02" type-id="FWM001">Instrukció</transition>';
  for (const invalid of [
    '<transition side="MIDDLE" kind="speech">⟦TRANSITION START⟧</transition>',
    '<transition side="START" kind="speech">⟦TRANSITION END⟧</transition>',
    '<transition side="START" kind="speech">üres jelölés</transition>',
    '<transition side="START" kind="speech" pair-id="PT02">⟦TRANSITION START⟧</transition>',
    '<transition side="START" kind="motion" pair-id="PT02" type-id="FWM001"> </transition>',
    '<transition side="START" kind="unknown">adat</transition>',
  ]) assert.throws(() => parseScript(add(invalid)), /transition/i);
  assert.throws(() => parseScript(add(motion + motion)), /transition/i);
});

test('rejects speech transitions outside narration and motion transitions inside it', () => {
  const speech = '<transition side="END" kind="speech">⟦TRANSITION END⟧</transition>';
  const motion = '<transition side="START" kind="motion" pair-id="PT02" type-id="FWM001">Instrukció</transition>';
  for (const [needle, replacement] of [
    ['<narration>Eredeti mondat 2', `${speech}\n<narration>Eredeti mondat 2`],
    ['<screen-action>Eredeti mozdulat', `<screen-action>${speech}Eredeti mozdulat`],
    ['<narration>Eredeti mondat 2', `<narration>${motion}Eredeti mondat 2`],
  ]) assert.throws(() => parseScript(writer.replace(needle, replacement)), /transition/i);
});

test('rejects transition attributes without separating whitespace', () => {
  const withTransition = writer.replace(
    '<narration>Eredeti mondat 2',
    '<narration><transition side="END"kind="speech">⟦TRANSITION END⟧</transition>Eredeti mondat 2',
  );
  assert.throws(() => parseScript(withTransition), /malformed transition attributes/i);
});

test('rejects a motion instruction that decodes to whitespace', () => {
  const withTransition = writer.replace(
    '<narration>Eredeti mondat 2',
    '<transition side="END" kind="motion" pair-id="PT02" type-id="FWM001">&#32;&#xA0;</transition>\n<narration>Eredeti mondat 2',
  );
  assert.throws(() => parseScript(withTransition), /motion transition END requires.*instruction/i);
});

test('rejects malformed transition closing tags', () => {
  const withTransition = writer.replace(
    '<narration>Eredeti mondat 2',
    '<narration><transition side="END" kind="speech">⟦TRANSITION END⟧</transition>Eredeti mondat 2',
  );
  for (const closing of ['</transition extra>', '</transition/>']) {
    assert.throws(() => parseScript(withTransition.replace('</transition>', closing)), /malformed transition closing tag/i);
  }
  assert.equal(byId(parseScript(withTransition).parts, '001-001-002').transitionEnd.kind, 'speech');
});
