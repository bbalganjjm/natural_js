// SPDX-License-Identifier: Apache-2.0
import { FrameworkError } from "../internal/framework-error.js";
import type { PageDefinition, PageHandle } from "../page/index.js";
import { mountInactivePage } from "../page/runtime.js";
import { bindDialog } from "./dialog.js";
import { popupHost } from "./popup.js";

export interface PopupOpening<Output, CloseData> {
  readonly ready: Promise<void>;
  readonly result: Promise<Output | undefined>;
  close(data?: CloseData): Promise<boolean>;
  dispose(): Promise<void>;
}

export interface PopupBinding<OpenData, CloseData, Output> {
  readonly ready: Promise<void>;
  open(request?: { data?: OpenData; opener?: HTMLElement | null }): PopupOpening<Output, CloseData>;
  dispose(): Promise<void>;
}

type Close<Output, CloseData> =
  | { reason: "output"; value: Output }
  | { reason: "request" | "cancel" | "native"; data: CloseData | undefined };

type End<Output, CloseData> = Close<Output, CloseData> | { reason: "abort" } | { reason: "error"; cause: unknown };
type CloseContext<OpenData, CloseData, Output> = Close<Output, CloseData> & {
  readonly openData: OpenData | undefined;
  readonly opener: HTMLElement | null;
};

function error(code: string, message: string, cause?: unknown): FrameworkError {
  return new FrameworkError({ api: "bindPopup", code, message, cause });
}

function aborted(): DOMException { return new DOMException("Popup operation aborted", "AbortError"); }

export function bindPopup<Input = unknown, Output = unknown, OpenData = unknown, CloseData = unknown>(
  dialog: HTMLDialogElement,
  definition: PageDefinition<Input, Output>,
  options: {
    input?: Input;
    preload?: boolean;
    lifetime?: "retain" | "recreate";
    modal?: boolean;
    escape?: boolean;
    openData?: OpenData;
    closeData?: CloseData;
    onLoad?: (root: HTMLElement) => void;
    onOpen?: (context: {
      readonly root: HTMLElement;
      readonly data: OpenData | undefined;
      readonly opener: HTMLElement | null;
      readonly signal: AbortSignal;
      output(value: Output): void;
      close(data?: CloseData): Promise<boolean>;
    }) => void;
    beforeClose?: (context: CloseContext<OpenData, CloseData, Output>) => boolean | void;
    onClose?: (context: CloseContext<OpenData, CloseData, Output>) => void;
  } = {}
): PopupBinding<OpenData, CloseData, Output> {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw error("POPUP_OPTIONS", "Popup options must be an object.");
  }
  const { input, preload = false, lifetime = "retain", modal = true, escape = true,
    openData, closeData, onLoad, onOpen, beforeClose, onClose } = options;
  if (typeof preload !== "boolean" || lifetime !== "retain" && lifetime !== "recreate" ||
      [onLoad, onOpen, beforeClose, onClose].some(hook => hook !== undefined && typeof hook !== "function")) {
    throw error("POPUP_OPTIONS", "Popup needs a supported lifetime, preload flag and callbacks.");
  }
  const host = popupHost(dialog, definition.view, "bindPopup");
  const shell = bindDialog(dialog, { modal, escape });
  const resources = new AbortController();
  type Prepared = {
    started: Promise<PageHandle<Output>>;
    page?: PageHandle<Output>;
    loaded: boolean;
    stopped: boolean;
    warmup?: Promise<void>;
  };
  type Opening = {
    prepared: Prepared;
    resources: AbortController;
    data: OpenData | undefined;
    opener: HTMLElement | null;
    shown: boolean;
    active: boolean;
    requesting: boolean;
    end?: End<Output, CloseData>;
    finished?: Promise<void>;
    nativeClosed?: () => void;
    nativeFallback?: number;
    detachOutput?: () => void;
    resolve: (value: Output | undefined) => void;
    reject: (cause: unknown) => void;
  };
  let prepared: Prepared | undefined;
  let current: Opening | undefined;
  let disposal: Promise<void> | undefined;
  let disposed = false;
  let remembered = openData;

  function call<T>(phase: string, callback: () => T): T {
    try {
      const value = callback();
      if (value && (typeof value === "object" || typeof value === "function") &&
          "then" in value && typeof value.then === "function") {
        void Promise.resolve(value).catch(() => {});
        throw new TypeError("Popup callbacks must finish synchronously.");
      }
      return value;
    } catch (cause) {
      throw error("POPUP_HOOK", `Popup ${phase} failed.`, cause);
    }
  }

  const attached = () => dialog.isConnected && host.parentElement === dialog &&
    (!prepared?.page?.root || host.contains(prepared.page.root));

  function prepare(): Prepared {
    if (prepared) return prepared;
    const item: Prepared = {
      loaded: false, stopped: false,
      started: Promise.resolve().then(() => {
        if (disposed || item.stopped || !attached()) throw aborted();
        return item.page = mountInactivePage(host, definition, input);
      })
    };
    prepared = item;
    return item;
  }

  function notifyLoad(item: Prepared): void {
    if (item.loaded) return;
    item.loaded = true;
    call("onLoad", () => onLoad?.(item.page!.root!));
  }

  async function drop(item: Prepared): Promise<void> {
    item.stopped = true;
    try { await (item.page ?? await item.started.catch(() => undefined))?.dispose(); }
    finally { if (prepared === item) prepared = undefined; }
  }

  function metadata(opening: Opening, end: Close<Output, CloseData>): CloseContext<OpenData, CloseData, Output> {
    return { ...end, openData: opening.data, opener: opening.opener };
  }

  async function finish(opening: Opening, end: End<Output, CloseData>): Promise<void> {
    const item = opening.prepared;
    let failure: { cause: unknown } | undefined;
    try {
      if (disposed || !opening.active || lifetime === "recreate" || end.reason === "abort" || end.reason === "error") {
        await drop(item);
      } else {
        await item.page!.deactivate();
      }
    } catch (cause) {
      try { await drop(item); }
      catch (cleanup) { failure = { cause: cleanup }; }
      if (!disposed || !(cause instanceof Error && cause.name === "AbortError")) failure ??= { cause };
    }
    if (current === opening) current = undefined;
    if (failure) {
      opening.reject(failure.cause);
      throw failure.cause;
    }
    if (end.reason === "error") opening.reject(end.cause);
    else if (end.reason === "abort") opening.reject(aborted());
    else {
      try {
        call("onClose", () => onClose?.(metadata(opening, end)));
        opening.resolve(end.reason === "output" ? end.value : undefined);
      } catch (cause) {
        opening.reject(cause);
        throw cause;
      }
    }
  }

  function endOpening(opening: Opening, end: End<Output, CloseData>, hide = true): Promise<void> {
    if (opening.finished) return opening.finished;
    opening.end = end;
    const closed = end.reason === "native" && dialog.open
      ? new Promise<void>(resolve => { opening.nativeClosed = resolve; })
      : Promise.resolve();
    const finished = closed.then(() => finish(opening, end));
    opening.finished = finished;
    void finished.catch(() => {});
    opening.detachOutput?.();
    opening.resources.abort();
    if (hide && opening.shown && !disposed) shell.hide();
    return finished;
  }

  function requestClose(opening: Opening, end: Close<Output, CloseData>): Promise<boolean> {
    if (opening.end || opening.requesting || current !== opening) return Promise.resolve(false);
    if (!attached()) return dispose().then(() => false);
    opening.requesting = true;
    try {
      const decision = call("beforeClose", () => beforeClose?.(metadata(opening, end)));
      if (decision !== undefined && typeof decision !== "boolean") {
        throw error("POPUP_HOOK", "Popup beforeClose must return a boolean or undefined.");
      }
      if (opening.end) return Promise.resolve(false);
      if (!attached()) return dispose().then(() => false);
      if (decision === false) return Promise.resolve(false);
      return endOpening(opening, end).then(() => true);
    } catch (cause) {
      return endOpening(opening, { reason: "error", cause }).then(() => { throw cause; });
    } finally {
      opening.requesting = false;
    }
  }

  const nativeClose = () => {
    if (!current || !current.shown && !dialog.open || current.end) return;
    const end: End<Output, CloseData> = attached() ? { reason: "native", data: closeData } : { reason: "abort" };
    void endOpening(current, end, false);
  };
  function confirmNativeClose(opening: Opening | undefined): void {
    if (!opening) return;
    clearTimeout(opening.nativeFallback);
    const resolve = opening.nativeClosed;
    delete opening.nativeClosed;
    resolve?.();
  }
  dialog.addEventListener("beforetoggle", event => {
    if (event.isTrusted && (event as ToggleEvent).newState === "closed") nativeClose();
  }, { signal: resources.signal });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    confirmNativeClose(current);
    nativeClose();
  }, { signal: resources.signal });
  dialog.addEventListener("cancel", event => {
    if (event.defaultPrevented || !escape || !current?.shown) return;
    event.preventDefault();
    void requestClose(current, { reason: "cancel", data: closeData }).catch(() => {});
  }, { signal: resources.signal });

  function dispose(): Promise<void> {
    if (disposal) return disposal;
    disposed = true;
    const closing = current, item = prepared;
    disposal = Promise.resolve().then(async () => {
      if (closing) {
        const finished = endOpening(closing, { reason: "abort" }, false);
        if (item) await drop(item);
        await finished;
      } else if (item) await drop(item);
    });
    resources.abort();
    if (closing) endOpening(closing, { reason: "abort" }, false);
    shell.dispose();
    confirmNativeClose(closing);
    return disposal;
  }

  const observer = new MutationObserver(() => {
    if (!attached()) { void dispose().catch(() => {}); return; }
    if (dialog.open) return;
    const opening = current;
    if (opening?.nativeClosed) {
      // The browser can restore focus after this mutation. Settle on its close event or the next task.
      opening.nativeFallback ??= window.setTimeout(() => {
        if (current === opening && !dialog.open) confirmNativeClose(opening);
      }, 0);
    } else nativeClose();
  });
  observer.observe(dialog.ownerDocument, { childList: true, subtree: true });
  observer.observe(dialog, { attributes: true, attributeFilter: ["open"] });
  resources.signal.addEventListener("abort", () => observer.disconnect(), { once: true });

  let ready = Promise.resolve();
  if (preload) {
    const item = prepare();
    ready = item.warmup = item.started.then(async page => {
      await page.ready;
      if (disposed || !attached()) throw aborted();
      notifyLoad(item);
    }).catch(async cause => {
      if (current?.prepared !== item) await drop(item);
      throw cause;
    });
  }
  void ready.catch(() => {});

  function live(opening: Opening): void {
    if (disposed || current !== opening || opening.end || !attached()) throw aborted();
  }

  function afterHook(opening: Opening): void {
    if (disposed || opening.end?.reason === "abort" || !attached()) throw aborted();
    if (opening.end?.reason === "error") throw opening.end.cause;
  }

  function expectOpenable(): void {
    if (disposed || !attached()) throw error("POPUP_HOST", "Popup requires its attached dialog and page host.");
    if (current) throw error("POPUP_ACTIVE", "Wait for the previous Popup opening to settle.");
  }

  return {
    ready,
    open(request = {}) {
      expectOpenable();
      const focused = dialog.ownerDocument.activeElement;
      const { data = remembered, opener = focused instanceof HTMLElement ? focused : null } = request;
      expectOpenable();
      const item = prepare();
      let resolve!: Opening["resolve"], reject!: Opening["reject"];
      const result = new Promise<Output | undefined>((accept, fail) => { resolve = accept; reject = fail; });
      void result.catch(() => {});
      const opening: Opening = {
        prepared: item, resources: new AbortController(),
        data, opener,
        shown: false, active: false, requesting: false, resolve, reject
      };
      current = opening;
      const output = (value: Output) => {
        if (opening.active && !opening.end) void requestClose(opening, { reason: "output", value }).catch(() => {});
      };
      const close = (data = closeData) => requestClose(opening, { reason: "request", data });
      const opened = (async () => {
        try {
          const page = await item.started;
          await (item.warmup ?? page.ready);
          live(opening);
          shell.show();
          opening.shown = true;
          if (opening.end && current === opening && !disposed && dialog.open && opening.end.reason !== "native") shell.hide();
          live(opening);
          opening.detachOutput = page.onOutput(output);
          await page.activate();
          live(opening);
          opening.active = true;
          call("onOpen", () => onOpen?.({ root: page.root!, data: opening.data, opener: opening.opener,
            signal: opening.resources.signal, output, close }));
          afterHook(opening);
          notifyLoad(item);
          afterHook(opening);
          remembered = opening.data;
        } catch (cause) {
          if (!opening.end) endOpening(opening, { reason: "error", cause });
          throw cause;
        }
      })();
      void opened.catch(() => {});
      return {
        ready: opened,
        result,
        close,
        dispose() { return endOpening(opening, { reason: "abort" }); }
      };
    },
    dispose
  };
}
