import test from "node:test";
import assert from "node:assert/strict";

import { normalizeCategory, getCategoryLabel } from "../public/src/domain/receiptCategory.js";

test("normalizeCategory keeps known values intact", () => {
  assert.equal(normalizeCategory("lazer"), "lazer");
  assert.equal(normalizeCategory("Lazer"), "lazer");
});

test("normalizeCategory falls back to 'outros' for unknown entries", () => {
  assert.equal(normalizeCategory("invalid"), "outros");
  assert.equal(normalizeCategory(null), "outros");
});

test("getCategoryLabel returns localized names", () => {
  assert.equal(getCategoryLabel("alimentacao"), "Alimentação");
  assert.equal(getCategoryLabel("unknown"), "Outros");
});
