import test from "node:test";
import assert from "node:assert/strict";

import { arrayBufferToBase64 } from "../public/src/utils/image.js";

test("arrayBufferToBase64 converts binary data to base64", () => {
  const bytes = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
  const encoded = arrayBufferToBase64(bytes.buffer);
  assert.equal(encoded, "SGVsbG8=");
});
