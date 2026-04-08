/* eslint-disable @typescript-eslint/no-require-imports */
const workerThreads = require("node:worker_threads");

function isPlainObject(value) {
  if (!value || typeof value !== "object") {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function stripFunctions(value, seen = new WeakMap()) {
  if (typeof value === "function") {
    return undefined;
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  if (seen.has(value)) {
    return seen.get(value);
  }

  if (Array.isArray(value)) {
    const cloned = value.map((item) => stripFunctions(item, seen));
    seen.set(value, cloned);
    return cloned;
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const cloned = {};
  seen.set(value, cloned);

  for (const [key, nestedValue] of Object.entries(value)) {
    const sanitized = stripFunctions(nestedValue, seen);

    if (sanitized !== undefined) {
      cloned[key] = sanitized;
    }
  }

  return cloned;
}

function patchPostMessage(target) {
  const original = target?.postMessage;

  if (typeof original !== "function") {
    return;
  }

  target.postMessage = function patchedPostMessage(value, ...rest) {
    try {
      return original.call(this, value, ...rest);
    } catch (error) {
      if (error?.name !== "DataCloneError") {
        throw error;
      }

      return original.call(this, stripFunctions(value), ...rest);
    }
  };
}

patchPostMessage(workerThreads.MessagePort?.prototype);
patchPostMessage(workerThreads.Worker?.prototype);
