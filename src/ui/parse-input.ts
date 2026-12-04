// SPDX-License-Identifier: Apache-2.0

export function drainAsyncParse(value: unknown): boolean {
  if (value === null || (typeof value !== "object" && typeof value !== "function") ||
      typeof (value as { then?: unknown }).then !== "function") return false;
  void Promise.resolve(value).catch(() => {});
  return true;
}
