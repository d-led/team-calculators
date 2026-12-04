// SPDX-FileCopyrightText: 2026 Team Calculators contributors
//
// SPDX-License-Identifier: Unlicense

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.js"],
    coverage: {
      provider: "istanbul",
      reporter: ["text", "json", "html", "lcov"],
      include: [
        "public/calculator.js",
        "public/storage.js",
        "public/queueing.js",
        "public/ai-boost.js",
        "public/teaming.js",
        "public/dora-optimize.js",
      ],
    },
  },
});
