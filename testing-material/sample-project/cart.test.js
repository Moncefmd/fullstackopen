import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTotal } from './cart.js';

test('calculates subtotal with no discount', () => {
  const items = [
    { name: 'Notebook', price: 12.5, quantity: 2 },
    { name: 'Pen', price: 1.5, quantity: 3 },
  ];
  assert.equal(calculateTotal(items), 29.5);
});

test('applies percentage discount correctly', () => {
  const items = [
    { name: 'Headphones', price: 40, quantity: 2 },
  ];
  // 25% off 80 should be 60
  assert.equal(calculateTotal(items, 25), 60);
});

test('handles empty cart', () => {
  assert.equal(calculateTotal([], 10), 0);
});

test('throws on invalid discountPercent', () => {
  assert.throws(() => calculateTotal([], -5), RangeError);
  assert.throws(() => calculateTotal([], 105), RangeError);
});
