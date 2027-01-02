import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatDateTime,
  formatNumber,
  formatOffset,
  intlLocale,
  parseOffset,
} from '../src/lib/format';

test('format dates compactly with full seconds on demand per locale', () => {
  const value = new Date(2026, 0, 15, 14, 5, 9);
  const en = formatDateTime(value, 'en');
  const id = formatDateTime(value, 'id');
  assert.equal(en, value.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }));
  assert.equal(id, value.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }));
  assert.ok(en.includes('Jan 15, 2026'));
  assert.ok(id.includes('15 Jan 2026'));
  assert.ok(!en.includes('09'));
  assert.ok(!id.includes('09'));
  const enFull = formatDateTime(value, 'en', true);
  const idFull = formatDateTime(value, 'id', true);
  assert.ok(enFull.includes('09'));
  assert.ok(idFull.includes('09'));
  assert.equal(enFull, value.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'medium' }));
  assert.equal(idFull, value.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' }));
});

test('format numbers and offsets with the active locale', () => {
  assert.equal(intlLocale('en'), 'en-US');
  assert.equal(intlLocale('id'), 'id-ID');
  assert.equal(formatNumber(3800, 'en'), '3,800');
  assert.equal(formatNumber(3800, 'id'), '3.800');
  assert.equal(formatOffset(-0.01, 'en'), '-0.01');
  assert.equal(formatOffset(-0.01, 'id'), '-0,01');
  assert.equal(formatOffset(1.25, 'id'), '1,25');
  assert.equal(formatOffset(-0, 'en'), '0');
  assert.equal(formatOffset(0, 'id'), '0');
});

test('parse locale decimals and reject invalid offsets', () => {
  assert.equal(parseOffset(' -0,01 '), -0.01);
  assert.equal(parseOffset('2.5'), 2.5);
  assert.equal(parseOffset('+3'), 3);
  assert.equal(parseOffset('\u22120.02'), -0.02);
  assert.equal(parseOffset(''), null);
  assert.equal(parseOffset('  '), null);
  assert.equal(parseOffset('abc'), null);
  assert.equal(parseOffset('1,2,3'), null);
  assert.equal(parseOffset('1.2.3'), null);
  assert.equal(parseOffset('Infinity'), null);
  assert.equal(parseOffset('1e3'), null);
});
