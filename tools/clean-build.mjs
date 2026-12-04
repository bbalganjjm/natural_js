// SPDX-License-Identifier: Apache-2.0
import { lstatSync, realpathSync, rmSync } from "node:fs";
import { join } from "node:path";

const build = join(realpathSync(new URL("../", import.meta.url)), "build");
const directory = lstatSync(build, { throwIfNoEntry: false });
if (directory) {
  if (!directory.isDirectory() || directory.isSymbolicLink()) {
    throw new Error("Build output must be a directory owned by the package: " + build);
  }
  rmSync(build, { recursive: true });
}
