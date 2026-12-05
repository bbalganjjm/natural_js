// SPDX-License-Identifier: Apache-2.0
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const archive = "7a3be74487a53a98124739790d4d8ab395c62703";

export function readLegacySource(path) {
  return execFileSync("git", ["cat-file", "--filters", `${archive}:${path}`], { cwd: root, encoding: "utf8" });
}
