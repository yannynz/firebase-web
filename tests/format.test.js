import test from "node:test";
import assert from "node:assert/strict";

import { dateToInputValue, inputValueToDate, toDecimal } from "../public/src/utils/format.js";

test("dateToInputValue formats dates for datetime-local inputs", () => {
  const date = new Date();
  date.setFullYear(2024, 4, 15);
  date.setHours(12, 45, 0, 0);
  const formatted = dateToInputValue(date);

  assert.match(formatted, /^2024-05-15T12:45$/);
});

test("inputValueToDate parses valid datetime-local strings", () => {
  const result = inputValueToDate("2024-05-15T09:30");
  assert.ok(result instanceof Date);
  assert.equal(result.getFullYear(), 2024);
  assert.equal(result.getMonth(), 4);
  assert.equal(result.getDate(), 15);
  assert.equal(result.getHours(), 9);
  assert.equal(result.getMinutes(), 30);
});

test("inputValueToDate returns null for invalid input", () => {
  assert.equal(inputValueToDate("invalid"), null);
});

test("toDecimal normalizes strings with commas and currency symbols", () => {
  assert.equal(toDecimal("R$ 1.234,56"), 1234.56);
  assert.equal(toDecimal("89,9"), 89.9);
});

test("toDecimal returns zero for invalid values", () => {
  assert.equal(toDecimal("abc"), 0);
  assert.equal(toDecimal({}), 0);
});
