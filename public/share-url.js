// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

// Continuous, shareable calculator state. The URL fragment is never sent to
// the server; only the existing sanitized input fields are encoded.

(() => {
  const TC = (globalThis.TeamCalculators ??= {});
  const { DEFAULTS, sanitizeInputs } = TC;

  const CONFIG_PREFIX = "#config=";
  const MAX_PAYLOAD_LENGTH = 16000;

  function base64UrlEncode(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }

  function base64UrlDecode(payload) {
    if (!/^[A-Za-z0-9_-]+$/.test(payload)) throw new Error("Invalid payload");
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }

  function encodeSharedInputs(inputs) {
    if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) {
      throw new TypeError("Calculator configuration must be an object");
    }
    const sanitized = sanitizeInputs(inputs);
    return base64UrlEncode(JSON.stringify(sanitized));
  }

  function sharedConfigHash(inputs) {
    return `${CONFIG_PREFIX}${encodeSharedInputs(inputs)}`;
  }

  function decodeSharedInputs(hash) {
    if (typeof hash !== "string" || !hash.startsWith(CONFIG_PREFIX))
      return null;
    const payload = hash.slice(CONFIG_PREFIX.length);
    if (!payload || payload.length > MAX_PAYLOAD_LENGTH) return null;
    try {
      const parsed = JSON.parse(base64UrlDecode(payload));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return null;
      }
      return sanitizeInputs({ ...DEFAULTS, ...parsed });
    } catch {
      return null;
    }
  }

  Object.assign(TC, {
    encodeSharedInputs,
    sharedConfigHash,
    decodeSharedInputs,
  });
})();
