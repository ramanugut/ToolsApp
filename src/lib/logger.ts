type LogFields = Record<string, unknown>;

function emit(level: string, message: string, fields?: LogFields) {
  const line = {
    level,
    message,
    ts: new Date().toISOString(),
    ...fields,
  };
  // Never log tokens
  const safe = JSON.stringify(line, (k, v) => {
    if (
      typeof k === "string" &&
      /(token|secret|password|authorization)/i.test(k)
    ) {
      return "[redacted]";
    }
    return v;
  });
  if (level === "error") console.error(safe);
  else console.log(safe);
}

export const log = {
  info: (message: string, fields?: LogFields) => emit("info", message, fields),
  warn: (message: string, fields?: LogFields) => emit("warn", message, fields),
  error: (message: string, fields?: LogFields) => emit("error", message, fields),
};
