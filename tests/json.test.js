import test from "node:test";
import assert from "node:assert/strict";

import { parseJsonCandidate } from "../public/src/utils/json.js";

test("parseJsonCandidate reads plain JSON objects", () => {
  const result = parseJsonCandidate('{"store":"McDonalds","total":45.9}');
  assert.deepEqual(result, { store: "McDonalds", total: 45.9 });
});

test("parseJsonCandidate handles fenced markdown blocks", () => {
  const payload = [
    "```json",
    '{ "store": "Padaria Central", "total": 12.5 }',
    "```",
  ].join("\n");

  const result = parseJsonCandidate(payload);
  assert.deepEqual(result, { store: "Padaria Central", total: 12.5 });
});

test("parseJsonCandidate extracts the first balanced JSON object from mixed text", () => {
  const payload = [
    "Resposta:",
    '{ "store": "Mercado XPTO", "total": 78.3 }',
    "Obrigado!",
  ].join("\n");

  const result = parseJsonCandidate(payload);
  assert.deepEqual(result, { store: "Mercado XPTO", total: 78.3 });
});

test("parseJsonCandidate ignores SSE prefixes and merges content", () => {
  const payload = [
    "data: {",
    'data:   "store": "Loja Teste",',
    'data:   "total": 19.99',
    "data: }",
  ].join("\n");

  const result = parseJsonCandidate(payload);
  assert.deepEqual(result, { store: "Loja Teste", total: 19.99 });
});

test("parseJsonCandidate clamps rawDate to first non-empty line", () => {
  const payload = `{
  "store": "SUPERMERCADO PARISIENE LTDA",
  "total": 3.49,
  "category": "alimentacao",
  "ts": "2025-10-24T13:59:20-03:00",
  "rawDate": "24/10/2025 13:59:20
ITEM CODIGO DESCRICAO
QTD. UN, VL UNIT(R$)"
}`;

  const result = parseJsonCandidate(payload);
  assert.equal(result.rawDate, "24/10/2025 13:59:20");
});

test("parseJsonCandidate tolerates truncated rawDate streams", () => {
  const payload = `{
  "store": "SUPERMERCADO PARISIENE LTDA",
  "total": 3.49,
  "category": "alimentacao",
  "ts": "2025-10-24T13:59:20-03:00",
  "rawDate": "24/10/2025 13:59:20

`;

  const result = parseJsonCandidate(payload);
  assert.equal(result.store, "SUPERMERCADO PARISIENE LTDA");
  assert.equal(result.rawDate, "24/10/2025 13:59:20");
});

test("parseJsonCandidate preserves inline quotes after clamping", () => {
  const payload = `{
  "store": "Loja \"Teste\" Centro",
  "total": 10.5,
  "category": "alimentacao",
  "ts": "2025-05-10T10:00:00-03:00",
  "rawDate": "Linha 1 com \"aspas\" e detalhes"
}`;

  const result = parseJsonCandidate(payload);
  assert.equal(result.store, "Loja \"Teste\" Centro");
  assert.equal(result.rawDate, "Linha 1 com\"aspas\" e detalhes");
});

test("parseJsonCandidate removes trailing commas in arrays and objects", () => {
  const payload = `{
  "store": "Mercado XPTO",
  "items": [
    { "description": "Produto 1", "quantity": 1, "unitPrice": 10.5, },
    { "description": "Produto 2", "quantity": 2, "unitPrice": 5.0, }
  ],
  "extras": {
    "note": "Texto qualquer",
  }
}`;

  const result = parseJsonCandidate(payload);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].description, "Produto 1");
  assert.equal(result.extras.note, "Texto qualquer");
});

test("parseJsonCandidate returns null when no JSON is present", () => {
  const result = parseJsonCandidate("Sem dados estruturados.");
  assert.equal(result, null);
});
