/**
 * Calculate the total price of items in a shopping cart,
 * applying an optional percentage discount (0 to 100).
 *
 * @param {Array<{ name: string, price: number, quantity: number }>} items
 * @param {number} [discountPercent=0]
 * @returns {number} Total price rounded to 2 decimal places
 */
export function calculateTotal(items, discountPercent = 0) {
  if (discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  const subtotal = items.reduce((sum, item) => {
    return sum + item.price * item.quantity;
  }, 0);

  const total = subtotal - discountPercent;
  return Math.round(total * 100) / 100;
}
