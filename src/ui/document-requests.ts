// SPDX-License-Identifier: Apache-2.0
import type { Communicator, RequestOptions } from "../comm/index.js";
import { FrameworkError } from "../internal/framework-error.js";
import { tabAbort } from "./tab-pages.js";

export interface DocumentRequestProgress {
  readonly pending: number;
  readonly total: number;
  readonly completed: number;
  readonly failed: number;
  readonly aborted: number;
}

type RequestOwner = Readonly<{ key: string | null; url: string }>;
type RequestEvent = (RequestOwner & Readonly<{ phase: "start" | "add" | "success" | "abort" }>) |
  (RequestOwner & Readonly<{ phase: "error"; cause: unknown }>) | Readonly<{ phase: "reset" }>;

export interface DocumentRequestOptions {
  block?: boolean;
  exclude?: (owner: RequestOwner) => boolean;
  onChange?: (progress: DocumentRequestProgress, event: RequestEvent) => void;
}

export type DocumentRequest = <Result>(communicator: Communicator, options: RequestOptions<Result>) => Promise<Result>;

const emptyProgress: DocumentRequestProgress = Object.freeze({ pending: 0, total: 0, completed: 0, failed: 0, aborted: 0 });

export function createDocumentRequests(root: HTMLElement, settings?: DocumentRequestOptions) {
  const { block = false, exclude, onChange } = settings ?? {};
  const error = (message: string) => new FrameworkError({ api: "bindDocuments", code: "DOCUMENT_PROGRESS", message });
  if (typeof block !== "boolean" || exclude !== undefined && typeof exclude !== "function" ||
      onChange !== undefined && typeof onChange !== "function") {
    throw error("Request progress needs a boolean block option and callable exclude and onChange options.");
  }
  function find(marker: string): HTMLElement | undefined {
    const owned = [...root.querySelectorAll<HTMLElement>(marker)].filter(node => node.closest("[data-documents]") === root);
    if (owned.length > 1) throw error(`Use one authored ${marker}.`);
    return owned[0];
  }
  const progressMarker = settings && find("[data-document-progress]");
  if (progressMarker && !(progressMarker instanceof HTMLProgressElement)) {
    throw error("Use a native progress element for request progress.");
  }
  const progress = progressMarker;
  const region = settings && find("[data-document-request-region]");
  if (block && (!region || progress && region.contains(progress))) {
    throw error("Put the blocking request region and progress element in separate authored containers.");
  }
  const attributes: {
    element: HTMLElement;
    name: string;
    original: string | null;
    pending: (state: DocumentRequestProgress) => string | null;
  }[] = [];
  function manage(element: HTMLElement, name: string, pending: (state: DocumentRequestProgress) => string | null): void {
    attributes.push({ element, name, original: element.getAttribute(name), pending });
  }
  if (progress) {
    manage(progress, "max", state => String(state.total));
    manage(progress, "value", state => String(state.completed));
    manage(progress, "hidden", () => null);
  }
  if (region) {
    manage(region, "aria-busy", () => "true");
    if (block) manage(region, "inert", () => "");
  }

  const lifetime = new AbortController();
  const notifications: { state: DocumentRequestProgress; event: RequestEvent; generation: number }[] = [];
  let current = emptyProgress;
  let generation = 0;
  let revision = 0;

  function render(state: DocumentRequestProgress): void {
    const expected = ++revision;
    for (const { element, name, original, pending } of attributes) {
      const value = state.pending ? pending(state) : original;
      if (element.getAttribute(name) === value) continue;
      if (value === null) element.removeAttribute(name);
      else element.setAttribute(name, value);
      // An authored custom element can reenter during either attribute write.
      if (revision !== expected) return;
    }
  }

  function publish(next: DocumentRequestProgress, event: RequestEvent): void {
    if (lifetime.signal.aborted) return;
    const state = current = Object.freeze(next);
    if (!onChange) return render(state);
    const nested = notifications.length > 0;
    notifications.push({ state, event: Object.freeze(event), generation });
    if (nested) return render(state);
    try {
      render(state);
      for (const notice of notifications) {
        if (lifetime.signal.aborted) break;
        if (notice.generation !== generation) continue;
        try {
          const observed: unknown = onChange(notice.state, notice.event);
          if (observed !== null && (typeof observed === "object" || typeof observed === "function")) {
            void Promise.resolve(observed).catch(cause => reportError(cause));
          }
        } catch (cause) { reportError(cause); }
      }
    } finally { notifications.length = 0; }
  }

  function bind(key: string | null, scope: AbortSignal = lifetime.signal): DocumentRequest {
    const ownerSignal = scope === lifetime.signal ? scope : AbortSignal.any([scope, lifetime.signal]);
    return async (communicator, options) => {
      const { url: destination, method, json, body, signal: callerSignal, decode } = options;
      const signal = callerSignal ? AbortSignal.any([ownerSignal, callerSignal]) : ownerSignal;
      if (signal.aborted) throw tabAbort();
      const url = destination instanceof URL ? new URL(destination.href) : destination;
      const owner = Object.freeze({ key, url: String(url) });
      const excluded = exclude?.(owner) === true;
      if (signal.aborted) throw tabAbort();
      const batch = generation;
      if (!excluded) {
        const start = current.pending === 0;
        const previous = start ? emptyProgress : current;
        publish({ ...previous, pending: previous.pending + 1, total: previous.total + 1 },
          { ...owner, phase: start ? "start" : "add" });
      }
      function settle(event: RequestEvent): void {
        if (excluded || generation !== batch || lifetime.signal.aborted) return;
        publish({ ...current, pending: current.pending - 1, completed: current.completed + 1,
          failed: current.failed + (event.phase === "error" ? 1 : 0), aborted: current.aborted + (event.phase === "abort" ? 1 : 0) }, event);
      }
      let value;
      try {
        if (signal.aborted) throw tabAbort();
        value = await communicator.request({ url, method, json, body, signal, decode });
        if (signal.aborted) throw tabAbort();
      } catch (cause) {
        const aborted = cause instanceof Error && cause.name === "AbortError" || signal.aborted && Object.is(cause, signal.reason);
        settle(aborted ? { ...owner, phase: "abort" } : { ...owner, phase: "error", cause });
        throw cause;
      }
      settle({ ...owner, phase: "success" });
      return value;
    };
  }

  return {
    bind,
    request: bind(null),
    state: () => current,
    reset() { generation++; publish(emptyProgress, { phase: "reset" }); },
    dispose() {
      if (lifetime.signal.aborted) return;
      current = emptyProgress;
      lifetime.abort();
      render(current);
    }
  };
}
