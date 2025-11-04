import test from "node:test";
import assert from "node:assert/strict";

import { ReceiptExtraction } from "../public/src/domain/receiptExtraction.js";

test("ReceiptExtraction.fromResponse normalizes payload", () => {
  const extraction = ReceiptExtraction.fromResponse({
    store: " Super Mercado Central ",
    total: "123,45",
    category: "lazer",
    ts: "2024-07-01T15:30:00-03:00",
    rawDate: "01/07/2024 15:30",
    items: [
      {
        description: " Assinatura de streaming ",
        quantity: "1",
        unitPrice: "123,45",
        totalPrice: "123,45",
      },
    ],
  });

  assert.equal(extraction.store, "Super Mercado Central");
  assert.equal(extraction.total, 123.45);
  assert.equal(extraction.category, "lazer");
  assert.equal(extraction.rawDate, "01/07/2024 15:30");
  assert.equal(extraction.ts.toISOString(), "2024-07-01T18:30:00.000Z");
  assert.equal(extraction.items.length, 1);
  assert.deepEqual(extraction.items[0], {
    description: "Assinatura de streaming",
    quantity: 1,
    unitPrice: 123.45,
    totalPrice: 123.45,
  });
});

test("ReceiptExtraction handles missing or invalid data gracefully", () => {
  const extraction = ReceiptExtraction.fromResponse({});

  assert.equal(extraction.store, "");
  assert.equal(extraction.total, 0);
  assert.equal(extraction.category, "outros");
  assert.ok(extraction.ts instanceof Date);
  assert.deepEqual(extraction.items, []);
});

test("withUpdates returns a new immutable instance", () => {
  const base = ReceiptExtraction.empty();
  const updated = base.withUpdates({
    store: "Padaria Bom Pão",
    total: 45.5,
    category: "alimentacao",
    items: [
      {
        description: "Pão francês",
        quantity: 4,
        unitPrice: 1.5,
        totalPrice: 6,
      },
      {
        description: "Café coado",
        quantity: 1,
        unitPrice: 3.5,
        totalPrice: 3.5,
      },
    ],
  });

  assert.notEqual(base, updated);
  assert.equal(updated.store, "Padaria Bom Pão");
  assert.equal(updated.total, 45.5);
  assert.equal(updated.category, "alimentacao");
  assert.equal(updated.items.length, 2);
  assert.equal(updated.items[0].description, "Pão francês");
  assert.equal(Object.isFrozen(updated), true);
});

test("toJSON yields a serializable object with ISO timestamp", () => {
  const extraction = ReceiptExtraction.fromResponse({
    store: "Café 24h",
    total: 9.9,
    category: "alimentacao",
    ts: "2024-01-10T08:15:00-03:00",
    items: [
      {
        description: "Café expresso",
        quantity: 1,
        unitPrice: 4.5,
        totalPrice: 4.5,
      },
      {
        description: "Bolo de laranja",
        quantity: 1,
        unitPrice: 5.4,
        totalPrice: 5.4,
      },
    ],
  });

  const serialized = extraction.toJSON();
  assert.deepEqual(serialized, {
    store: "Café 24h",
    total: 9.9,
    category: "alimentacao",
    ts: "2024-01-10T11:15:00.000Z",
    rawDate: null,
    items: [
      {
        description: "Café expresso",
        quantity: 1,
        unitPrice: 4.5,
        totalPrice: 4.5,
      },
      {
        description: "Bolo de laranja",
        quantity: 1,
        unitPrice: 5.4,
        totalPrice: 5.4,
      },
    ],
  });
});
