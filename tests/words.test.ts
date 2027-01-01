import assert from 'node:assert/strict';
import { test } from 'node:test';
import { join } from '../src/data.ts';
import type { CameraFile, NowFile } from '../src/data.ts';
import { findPlaces, miles, readQuery } from '../src/search.ts';
import { ago, caution, headline, isOld, summary } from '../src/words.ts';

const owners = { a: { name: 'A road department', state: 'Ohio', link: 'https://example.com/', show: 'link' as const } };
const list: CameraFile = { v: 1, list: 'x', owners, cameras: [['a-1', 40, -100, 'One', 'a', ''], ['a-2', 41, -101, 'Two', 'a', ''], ['a-3', 42, -102, 'Three', 'a', ''], ['a-4', 43, -103, 'Four', 'a', '']] };
const now: NowFile = { v: 1, made: 1_800_000_000, list: 'x', look: 's-d?', sure: '9075', ago: [10, 0, 600, 30], celsius: [-4, null, 2, null] };

test('the two files come together, without cameras that say nothing about now', () => {
  const { cameras } = join(list, now, now.made + 60);
  assert.deepEqual(cameras.map((c) => [c.id, c.look]), [['a-1', 'snowy'], ['a-4', 'unsure']]); // one has no picture, one is ten hours old
  assert.equal(cameras[0].at, now.made - 600);
  assert.equal(cameras[0].sure, 0.9);
});

test('a result that is not sure says so', () => {
  assert.equal(headline({ look: 'snowy', sure: 0.9 }), 'Looks snowy');
  assert.equal(headline({ look: 'snowy', sure: 0.6 }), 'May be snowy');
  assert.equal(headline({ look: 'unsure', sure: 0.9 }), 'Can’t tell');
});

test('no words ever call a road safe or clear', () => {
  for (const look of ['snowy', 'wet', 'dry', 'unsure'] as const)
    for (const celsius of [-10, 1, 20, null]) assert.doesNotMatch(`${headline({ look, sure: 1 })} ${caution({ look, celsius })}`, /\bsafe|clear\b/i);
});

test('wet or dry near freezing comes with a word about ice', () => {
  assert.match(caution({ look: 'wet', celsius: 0 }), /32°F.*ice/);
  assert.match(caution({ look: 'dry', celsius: -5 }), /ice/);
  assert.doesNotMatch(caution({ look: 'wet', celsius: 12 }), /ice/);
});

test('times and old pictures', () => {
  assert.equal(ago(1000, 1030), 'just now');
  assert.equal(ago(0, 45 * 60), '45 min ago');
  assert.equal(ago(0, 3600), '1 hr ago');
  assert.equal(ago(0, 93 * 60), '1 hr 33 min ago');
  assert.equal(ago(0, 5 * 3600), '5 hr ago');
  assert.equal(isOld(0, 3600), false);
  assert.equal(isOld(0, 3 * 3600), true);
});

test('the line on the card', () => {
  const none = { snowy: 0, wet: 0, dry: 0, unsure: 0 };
  assert.equal(summary(none), 'No cameras here');
  assert.equal(summary({ ...none, snowy: 1, dry: 3 }), '1 of 4 cameras here looks snowy');
  assert.equal(summary({ ...none, snowy: 1200, dry: 300 }), '1,200 of 1,500 cameras here look snowy');
  assert.equal(summary({ ...none, dry: 1 }), 'The one camera here sees no snow');
  assert.equal(summary({ ...none, dry: 30, unsure: 9 }), 'No snow seen by the 39 cameras here');
  assert.equal(summary({ ...none, unsure: 12 }), 'None of the 12 cameras here can tell');
});

test('towns and ZIP codes', () => {
  assert.deepEqual(readQuery('Springfield, IL'), { text: 'springfield', state: 'IL', file: 's' });
  assert.deepEqual(readQuery('59901'), { text: '59901', state: '', file: '5' });
  assert.equal(readQuery('x'), null);
  const rows = [['Springfield', 'MO', 37.2, -93.3], ['Springfield', 'IL', 39.8, -89.6], ['Springfield Gardens', 'NY', 40.7, -73.8]] as never;
  assert.equal(findPlaces({ text: 'springfield', state: 'IL', file: 's' }, rows, null)[0].label, 'Springfield, IL');
  assert.equal(findPlaces({ text: 'springfield', state: '', file: 's' }, rows, { lat: 39.8, lng: -89.6 })[0].label, 'Springfield, IL');
  assert.ok(Math.abs(miles({ lat: 40, lng: -100 }, { lat: 41, lng: -100 }) - 69) < 1);
});
