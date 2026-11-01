import assert from 'node:assert/strict';
import test from 'node:test';
import { geometryFingerprint } from './masking.js';

test('unrelated page updates do not invalidate unchanged private-field masks', () => {
  const viewport = [1440, 900];
  const position = [0, 0, 0, 0, 1];
  const privateFields = [[400, 250, 260, 42]];
  const before = geometryFingerprint(viewport, position, privateFields);
  // The page can update text and images between snapshots. Geometry is the
  // security-relevant input for this screenshot's private-field mask.
  const after = geometryFingerprint([...viewport], [...position], privateFields.map(rect => [...rect]));
  assert.equal(after, before);
});

test('moving, adding, or scrolling a private field invalidates the snapshot', () => {
  const viewport = [1440, 900];
  const position = [0, 0, 0, 0, 1];
  const fields = [[400, 250, 260, 42]];
  const before = geometryFingerprint(viewport, position, fields);
  assert.notEqual(geometryFingerprint(viewport, position, [[400, 180, 260, 42]]), before);
  assert.notEqual(geometryFingerprint(viewport, position, [...fields, [400, 310, 260, 42]]), before);
  assert.notEqual(geometryFingerprint(viewport, [0, 70, 0, 0, 1], fields), before);
  assert.notEqual(geometryFingerprint([1200, 900], position, fields), before);
});
