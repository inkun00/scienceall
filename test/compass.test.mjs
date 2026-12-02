import assert from 'node:assert/strict';
import test from 'node:test';
import { compassBearing } from '../app/physics/magnets.js';

test('a compass follows the local pole field and returns north away from the magnet', () => {
  const bar = { x: 200, y: 96, northAngle: 0 };
  const eastOfBar = { x: 250, y: 96 };
  const near = compassBearing(eastOfBar, [bar]);
  const reversed = compassBearing(eastOfBar, [{ ...bar, northAngle: Math.PI }]);
  assert.ok(near > 70 && near < 90);
  assert.ok(reversed > 270 && reversed < 290);
  assert.ok(compassBearing({ x: 390, y: 96 }, [bar]) < 10);
  assert.equal(compassBearing(eastOfBar, []), 0);
});
