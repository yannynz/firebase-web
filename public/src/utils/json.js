const MAX_RAW_DATE_LENGTH = 120;

function tryParse(candidate) {
  if (!candidate) {
    return null;
  }

  try {
    return JSON.parse(candidate);
  } catch (error) {
    if (error instanceof SyntaxError) {
      console.warn("[parseJsonCandidate] SyntaxError:", error.message);
    }
    return null;
  }
}

function stripMarkdownFence(text) {
  const fenceMatch = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/im);
  return fenceMatch ? fenceMatch[1].trim() : text;
}

function stripSseDataPrefix(text) {
  const lines = text.split(/\r?\n/);
  let changed = false;

  const sanitized = lines.map((line) => {
    const match = line.match(/^\s*data:\s*(.*)$/i);
    if (match) {
      changed = true;
      return match[1];
    }
    return line;
  });

  return changed ? sanitized.join("\n").trim() : text;
}

function decodeLooseJsonString(value) {
  let result = "";

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];

    if (char !== "\\") {
      result += char;
      continue;
    }

    const next = value[index + 1];
    if (next === undefined) {
      result += "\\";
      break;
    }

    switch (next) {
      case "n":
        result += "\n";
        index += 1;
        continue;
      case "r":
        result += "\r";
        index += 1;
        continue;
      case "t":
        result += "\t";
        index += 1;
        continue;
      case '"':
      case "\\":
      case "/":
        result += next;
        index += 1;
        continue;
      case "u": {
        const hex = value.slice(index + 2, index + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          result += String.fromCharCode(Number.parseInt(hex, 16));
          index += 5;
          continue;
        }
        break;
      }
      default:
        break;
    }

    result += next;
    index += 1;
  }

  return result;
}

function encodeJsonString(value) {
  let result = "";

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];

    switch (char) {
      case '"':
        result += '\\"';
        break;
      case "\\":
        result += "\\\\";
        break;
      case "\n":
        result += "\\n";
        break;
      case "\r":
        result += "\\r";
        break;
      case "\t":
        result += "\\t";
        break;
      default: {
        const code = char.charCodeAt(0);
        if (code < 0x20) {
          result += `\\u${code.toString(16).padStart(4, "0")}`;
        } else {
          result += char;
        }
        break;
      }
    }
  }

  return result;
}

function normalizeRawDateField(text) {
  let working = text;
  const pattern = /"rawDate"\s*:\s*"/g;
  let match;

  while ((match = pattern.exec(working)) !== null) {
    const fieldStart = match.index;
    const valueStart = match.index + match[0].length;

    let cursor = valueStart;
    let escape = false;
    let closingIndex = -1;

    while (cursor < working.length) {
      const current = working[cursor];
      if (escape) {
        escape = false;
      } else if (current === "\\") {
        escape = true;
      } else if (current === '"') {
        closingIndex = cursor;
        break;
      }
      cursor += 1;
    }

    const rawValue =
      closingIndex !== -1 ? working.slice(valueStart, closingIndex) : working.slice(valueStart);
    const decoded = decodeLooseJsonString(rawValue);
    if (decoded === null) {
      pattern.lastIndex = valueStart;
      continue;
    }

    const lines = decoded.split(/\r?\n/);
    const firstNonEmpty = lines.find((line) => line.trim().length > 0) ?? "";

    const targetLine = firstNonEmpty.trim().replace(/\s+(\\?")/g, "$1");

    const replacement =
      firstNonEmpty.length === 0
        ? '"rawDate": null'
        : `"rawDate": "${encodeJsonString(targetLine.slice(0, MAX_RAW_DATE_LENGTH))}"`;

    const suffixIndex = closingIndex !== -1 ? closingIndex + 1 : valueStart + rawValue.length;
    const prefix = working.slice(0, fieldStart);
    const suffix = working.slice(suffixIndex);

    working = `${prefix}${replacement}${suffix}`;
    pattern.lastIndex = prefix.length + replacement.length;
  }

  return working;
}

function escapeBareControlChars(text) {
  let inString = false;
  let escape = false;
  let changed = false;
  let result = "";

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (escape) {
        escape = false;
        result += char;
        continue;
      }

      if (char === "\\") {
        escape = true;
        result += char;
        continue;
      }

      if (char === '"') {
        let lookaheadIndex = index + 1;
        while (lookaheadIndex < text.length && /\s/.test(text[lookaheadIndex])) {
          lookaheadIndex += 1;
        }
        const lookahead = text[lookaheadIndex];
        const isTerminator =
          lookahead === ":" ||
          lookahead === "," ||
          lookahead === "}" ||
          lookahead === "]" ||
          lookahead === undefined;

        if (isTerminator) {
          inString = false;
          result += char;
        } else {
          changed = true;
          result += '\\"';
        }
        continue;
      }

      const code = char.charCodeAt(0);
      if (code < 0x20) {
        changed = true;
        if (char === "\n") {
          result += "\\n";
        } else if (char === "\r") {
          result += "\\r";
        } else if (char === "\t") {
          result += "\\t";
        } else {
          result += `\\u${code.toString(16).padStart(4, "0")}`;
        }
        continue;
      }

      result += char;
      continue;
    }

    if (char === '"') {
      inString = true;
      result += char;
      continue;
    }

    result += char;
  }

  return changed ? result : text;
}

function stripTrailingCommas(text) {
  let inString = false;
  let escape = false;
  let changed = false;
  let result = "";

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      result += char;
      if (escape) {
        escape = false;
      } else if (char === "\\") {
        escape = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      result += char;
      continue;
    }

    if (char === ",") {
      let lookaheadIndex = index + 1;
      while (lookaheadIndex < text.length && /\s/.test(text[lookaheadIndex])) {
        lookaheadIndex += 1;
      }
      const lookahead = text[lookaheadIndex];
      if (lookahead === "}" || lookahead === "]") {
        changed = true;
        continue;
      }
    }

    result += char;
  }

  return changed ? result : text;
}

function balanceJsonStructures(text) {
  let inString = false;
  let escape = false;
  let braceBalance = 0;
  let bracketBalance = 0;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (escape) {
        escape = false;
      } else if (char === "\\") {
        escape = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === "{") {
      braceBalance += 1;
      continue;
    }

    if (char === "}") {
      if (braceBalance > 0) {
        braceBalance -= 1;
      }
      continue;
    }

    if (char === "[") {
      bracketBalance += 1;
      continue;
    }

    if (char === "]") {
      if (bracketBalance > 0) {
        bracketBalance -= 1;
      }
    }
  }

  let result = text;
  if (inString) {
    result += '"';
  }
  if (braceBalance > 0) {
    result += "}".repeat(braceBalance);
  }
  if (bracketBalance > 0) {
    result += "]".repeat(bracketBalance);
  }
  return result;
}

function findBalancedJson(text) {
  const length = text.length;

  for (let start = 0; start < length; start += 1) {
    const char = text[start];
    if (char !== "{" && char !== "[") {
      continue;
    }

    const stack = [];
    let inString = false;
    let escape = false;

    for (let index = start; index < length; index += 1) {
      const current = text[index];

      if (inString) {
        if (escape) {
          escape = false;
        } else if (current === "\\") {
          escape = true;
        } else if (current === '"') {
          inString = false;
        }
        continue;
      }

      if (current === '"') {
        inString = true;
        continue;
      }

      if (current === "{" || current === "[") {
        stack.push(current);
        continue;
      }

      if (current === "}" || current === "]") {
        if (stack.length === 0) {
          break;
        }
        const last = stack[stack.length - 1];
        if ((current === "}" && last !== "{") || (current === "]" && last !== "[")) {
          break;
        }
        stack.pop();
        if (stack.length === 0) {
          return text.slice(start, index + 1);
        }
      }
    }
  }

  return null;
}

function tryEvalLiteral(text) {
  if (!text) {
    return null;
  }

  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }

  if (!/^[\[{]/.test(trimmed)) {
    return null;
  }

  if (/[`;$]/.test(trimmed)) {
    return null;
  }

  try {
    // eslint-disable-next-line no-new-func
    return Function(`"use strict"; return (${trimmed});`)();
  } catch {
    return null;
  }
}

export function parseJsonCandidate(text) {
  if (!text) {
    return null;
  }

  const base = stripMarkdownFence(stripSseDataPrefix(text));

  let attempt = tryParse(base);
  if (attempt) {
    return attempt;
  }

  const escapedControls = escapeBareControlChars(base);
  const normalizedRawDate = normalizeRawDateField(escapedControls);
  const withoutTrailingCommas = stripTrailingCommas(normalizedRawDate);
  const balancedStructures = balanceJsonStructures(withoutTrailingCommas);

  const candidates = [
    withoutTrailingCommas,
    balancedStructures,
    normalizedRawDate,
    escapedControls,
  ];

  const seen = new Set();
  for (const candidateText of candidates) {
    if (!candidateText || seen.has(candidateText)) {
      continue;
    }
    seen.add(candidateText);
    attempt = tryParse(candidateText);
    if (attempt) {
      return attempt;
    }
  }

  attempt = tryEvalLiteral(base);
  if (attempt) {
    return attempt;
  }

  const balanced = findBalancedJson(base);
  if (balanced) {
    const finalAttempt = tryParse(balanced);
    if (finalAttempt) {
      return finalAttempt;
    }
  }

  console.error("Failed to parse JSON after all attempts.");
  return null;
}
