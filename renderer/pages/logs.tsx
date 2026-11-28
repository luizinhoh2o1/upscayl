import { ELECTRON_COMMANDS } from "@common/electron-commands";
import useTranslation from "@/components/hooks/use-translation";
import {
  CheckIcon,
  ClipboardIcon,
  FilterXIcon,
  ScrollTextIcon,
  Trash2Icon,
} from "lucide-react";
import Head from "next/head";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Log lines are written as "[TAG] rest of the message". Anything without a
 * known tag renders as plain text, so untagged output is never swallowed.
 */
const TAG_STYLES: Record<string, string> = {
  ERROR: "bg-error/20 text-error",
  INVALID: "bg-error/20 text-error",
  CANCELLED: "bg-warning/20 text-warning",
  STOP: "bg-warning/20 text-warning",
  DONE: "bg-success/20 text-success",
  META: "bg-success/20 text-success",
  OUTPUT: "bg-success/20 text-success",
  UPSCAYL: "bg-primary/20 text-primary",
  RUN: "bg-primary/20 text-primary",
  PROGRESS: "bg-primary/20 text-primary",
  IMAGE: "bg-info/20 text-info",
  FILE: "bg-info/20 text-info",
  FOLDER: "bg-info/20 text-info",
  PASTE: "bg-info/20 text-info",
  MODEL: "bg-secondary/20 text-secondary",
  GPU: "bg-secondary/20 text-secondary",
  SYSTEM: "bg-secondary/20 text-secondary",
  BACKEND: "bg-secondary/20 text-secondary",
  APP: "bg-base-content/10 text-base-content/70",
  CONFIG: "bg-base-content/10 text-base-content/70",
  BOOKMARK: "bg-base-content/10 text-base-content/70",
  UPDATE: "bg-base-content/10 text-base-content/70",
  RESET: "bg-base-content/10 text-base-content/70",
  NEWS: "bg-base-content/10 text-base-content/70",
  CMD: "bg-base-content/10 text-base-content/70",
};

const TAG_PATTERN = /^\[([A-Z_]+)\]\s*/;

// Strings (optionally followed by ":", which makes them object keys), then
// literals, numbers, and structural punctuation.
const JSON_TOKEN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],]/g;

const tokenClass = (token: string, isKey: boolean) => {
  if (isKey) return "text-info";
  if (token.startsWith('"')) return "text-success";
  if (token === "true" || token === "false" || token === "null")
    return "text-secondary";
  if (/^[-\d]/.test(token)) return "text-warning";
  return "text-base-content/40";
};

/** Splits a JSON blob into coloured spans, leaving whitespace untouched. */
const highlightJson = (json: string) => {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  for (const match of Array.from(json.matchAll(JSON_TOKEN))) {
    const start = match.index ?? 0;
    if (start > cursor) nodes.push(json.slice(cursor, start));

    const [token, quoted, colon] = match;
    if (quoted && colon) {
      // Key and its ":" are separate colours, so push them separately.
      nodes.push(
        <span key={start} className={tokenClass(quoted, true)}>
          {quoted}
        </span>,
        <span key={`${start}-colon`} className="text-base-content/40">
          {colon}
        </span>,
      );
    } else {
      nodes.push(
        <span key={start} className={tokenClass(token, false)}>
          {token}
        </span>,
      );
    }
    cursor = start + token.length;
  }

  if (cursor < json.length) nodes.push(json.slice(cursor));
  return nodes;
};

/**
 * A message is "<text> <json>" whenever an object was logged. Only the part
 * that actually parses as JSON gets highlighted, so plain messages containing
 * braces or quotes are left alone.
 */
const splitJson = (message: string) => {
  const start = message.search(/[{[]/);
  if (start === -1) return { text: message, json: null };

  const candidate = message.slice(start);
  try {
    JSON.parse(candidate);
  } catch {
    return { text: message, json: null };
  }
  return { text: message.slice(0, start), json: candidate };
};

const LogMessage = ({ message }: { message: string }) => {
  const { text, json } = splitJson(message);

  return (
    <span className="whitespace-pre-wrap break-words">
      {text}
      {json && highlightJson(json)}
    </span>
  );
};

const LogLine = ({ line }: { line: string }) => {
  const match = TAG_PATTERN.exec(line);
  const style = match && TAG_STYLES[match[1]];

  if (!match || !style) return <LogMessage message={line} />;

  return (
    <>
      <span
        className={`mr-2 shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] font-semibold tracking-wide ${style}`}
      >
        {match[1]}
      </span>
      <LogMessage message={line.slice(match[0].length)} />
    </>
  );
};

const LogsPage = () => {
  const t = useTranslation();
  const [lines, setLines] = useState<string[]>([]);
  const [follow, setFollow] = useState(true);
  const [isCopied, setIsCopied] = useState(false);
  // Empty means "no filter", which keeps untagged lines visible too.
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Lines produced before this window opened are buffered in the main process.
    window.electron
      .invoke(ELECTRON_COMMANDS.GET_LOG_LINES, null)
      .then((buffered: string[]) => setLines(buffered ?? []))
      .catch(() => setLines([]));

    window.electron.on(
      ELECTRON_COMMANDS.LOG_WINDOW_APPEND,
      (_, newLines: string[]) => {
        setLines((prev) => [...prev, ...newLines]);
      },
    );
  }, []);

  // Only tags actually present are offered, so the bar reflects this session.
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const line of lines) {
      const tag = TAG_PATTERN.exec(line)?.[1];
      if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return Array.from(counts).sort((a, b) => a[0].localeCompare(b[0]));
  }, [lines]);

  const visibleLines = useMemo(() => {
    if (selectedTags.length === 0) return lines;
    return lines.filter((line) => {
      const tag = TAG_PATTERN.exec(line)?.[1];
      return tag ? selectedTags.includes(tag) : false;
    });
  }, [lines, selectedTags]);

  const toggleTag = (tag: string) =>
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );

  useEffect(() => {
    if (follow) endRef.current?.scrollIntoView();
  }, [visibleLines, follow]);

  return (
    <div className="flex h-screen flex-col bg-base-300 text-base-content">
      <Head>
        <title>Upscayl LOGS</title>
      </Head>

      <div className="flex items-center gap-2 border-b border-base-100 p-3">
        <p className="text-sm font-medium">
          {t("SETTINGS.LOG_AREA.WINDOW_TITLE")}
        </p>
        <span className="text-xs text-base-content/60">
          {selectedTags.length === 0
            ? `(${lines.length})`
            : `(${visibleLines.length}/${lines.length})`}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              className="toggle toggle-sm"
              checked={follow}
              onChange={(e) => setFollow(e.currentTarget.checked)}
            />
            {t("SETTINGS.LOG_AREA.FOLLOW")}
          </label>
          <button
            className="btn btn-primary btn-xs"
            onClick={() => {
              // Copy what is on screen: with a filter on, that is the point.
              navigator.clipboard.writeText(visibleLines.join("\n"));
              setIsCopied(true);
              setTimeout(() => setIsCopied(false), 2000);
            }}
          >
            {isCopied ? (
              <>
                <CheckIcon className="mr-1 h-3.5 w-3.5 text-success" />
                {t("SETTINGS.LOG_AREA.ON_COPY")}
              </>
            ) : (
              <>
                <ClipboardIcon className="mr-1 h-3.5 w-3.5" />
                {t("SETTINGS.LOG_AREA.BUTTON_TITLE")}
              </>
            )}
          </button>
          <button
            className="btn btn-ghost btn-xs"
            onClick={() => setLines([])}
            title={t("SETTINGS.LOG_AREA.CLEAR")}
          >
            <Trash2Icon className="mr-1 h-3.5 w-3.5" />
            {t("SETTINGS.LOG_AREA.CLEAR")}
          </button>
        </div>
      </div>

      {tagCounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-base-100 px-3 py-2">
          {tagCounts.map(([tag, count]) => {
            const isSelected = selectedTags.includes(tag);
            return (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                aria-pressed={isSelected}
                className={`rounded px-1.5 py-0.5 text-[0.65rem] font-semibold tracking-wide transition-opacity ${
                  TAG_STYLES[tag] ?? "bg-base-content/10 text-base-content/70"
                } ${isSelected || selectedTags.length === 0 ? "opacity-100" : "opacity-40"} ${
                  isSelected ? "ring-1 ring-current" : ""
                }`}
              >
                {tag}
                <span className="ml-1 font-normal opacity-70">{count}</span>
              </button>
            );
          })}
          {selectedTags.length > 0 && (
            <button
              className="btn btn-ghost btn-xs"
              onClick={() => setSelectedTags([])}
            >
              <FilterXIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {visibleLines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-base-200 p-4">
          <ScrollTextIcon className="h-10 w-10 text-base-content/30" />
          <p className="text-sm text-base-content/60">
            {t("SETTINGS.LOG_AREA.NO_LOGS")}
          </p>
        </div>
      ) : (
        <code
          // globals.css applies select-none to "*", which hits every child on
          // its own, so the descendants have to opt back in too.
          className="flex flex-1 select-text flex-col overflow-y-auto bg-base-200 p-4 font-mono text-xs [&_*]:select-text"
        >
          {visibleLines.map((line, index) => (
            <p
              key={index}
              // Entries can be multi-line (pretty-printed JSON, error stacks),
              // so preserve newlines and indentation instead of collapsing them.
              className="flex items-start border-l-2 border-transparent py-1 pl-2 hover:border-primary hover:bg-base-300/40"
            >
              <LogLine line={line} />
            </p>
          ))}
          <div ref={endRef} />
        </code>
      )}
    </div>
  );
};

export default LogsPage;
