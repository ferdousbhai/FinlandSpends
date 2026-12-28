import { useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Quote,
} from "lucide-react";
import type { Locale } from "@/data";
import { t } from "@/i18n/messages";
import { downloadTextFile } from "@/lib/csv";
import { buildAbsoluteUrl, buildIframeSnippet } from "@/lib/router";

interface ExportSpec {
  filename: string;
  getContent: () => string;
}

interface ShareToolkitProps {
  locale: Locale;
  /** Root-relative path for the shareable URL, e.g. /en/budget/helsinki */
  sharePath: string;
  /** Root-relative path for the chromeless journalist embed, e.g. /en/embed/budget?slug=helsinki */
  embedPath?: string;
  /** Accessible title placed on the generated <iframe> snippet */
  embedTitle?: string;
  /** Suggested iframe height in pixels */
  embedHeight?: number;
  /** Ready-to-share X / LinkedIn / citation summary in the active locale */
  summaryText: string;
  csvExport?: ExportSpec;
  jsonExport?: ExportSpec;
  compact?: boolean;
  className?: string;
}

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ShareToolkit({
  locale,
  sharePath,
  embedPath,
  embedTitle,
  embedHeight = 420,
  summaryText,
  csvExport,
  jsonExport,
  compact = false,
  className = "",
}: ShareToolkitProps) {
  const [copiedKey, setCopiedKey] = useState<"link" | "summary" | "embed" | null>(
    null,
  );
  const [showEmbed, setShowEmbed] = useState(false);

  const absoluteShareUrl = buildAbsoluteUrl(sharePath);
  const resolvedEmbedTitle = embedTitle ?? t(locale, "siteName");
  const iframeSnippet = embedPath
    ? buildIframeSnippet(embedPath, resolvedEmbedTitle, embedHeight)
    : null;

  const triggerCopy = async (
    key: "link" | "summary" | "embed",
    value: string,
  ) => {
    const ok = await copyToClipboard(value);
    if (!ok) return;
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const btnSize = compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-xs";

  return (
    <div className={`space-y-2.5 ${className}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => void triggerCopy("link", absoluteShareUrl)}
          className={`fs-btn-secondary ${btnSize}`}
        >
          {copiedKey === "link" ? (
            <Check className="size-3.5 text-surplus" aria-hidden="true" />
          ) : (
            <Link2 className="size-3.5" aria-hidden="true" />
          )}
          <span>
            {copiedKey === "link"
              ? t(locale, "shareCopied")
              : t(locale, "shareCopyLink")}
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            void triggerCopy(
              "summary",
              `${summaryText.trim()}\n${absoluteShareUrl}`,
            )
          }
          className={`fs-btn-secondary ${btnSize}`}
        >
          {copiedKey === "summary" ? (
            <Check className="size-3.5 text-surplus" aria-hidden="true" />
          ) : (
            <Quote className="size-3.5" aria-hidden="true" />
          )}
          <span>
            {copiedKey === "summary"
              ? t(locale, "shareCopied")
              : t(locale, "shareCopySummary")}
          </span>
        </button>

        {embedPath && iframeSnippet && (
          <button
            type="button"
            aria-expanded={showEmbed}
            onClick={() => setShowEmbed((prev) => !prev)}
            className={`${showEmbed ? "fs-btn-primary" : "fs-btn-secondary"} ${btnSize}`}
          >
            <Code2 className="size-3.5" aria-hidden="true" />
            <span>{t(locale, "shareEmbed")}</span>
          </button>
        )}

        {csvExport && (
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                csvExport.getContent(),
                csvExport.filename,
                "text/csv;charset=utf-8;",
              )
            }
            className={`fs-btn-secondary ${btnSize}`}
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>{t(locale, "downloadCsv")}</span>
          </button>
        )}

        {jsonExport && (
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                jsonExport.getContent(),
                jsonExport.filename,
                "application/json;charset=utf-8;",
              )
            }
            className={`fs-btn-secondary ${btnSize}`}
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>{t(locale, "downloadJson")}</span>
          </button>
        )}
      </div>

      {showEmbed && embedPath && iframeSnippet && (
        <div className="rounded-[2px] border border-border bg-paper-subtle p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="fs-mono-code text-muted">
              {t(locale, "shareEmbedLabel")}
            </span>
            <div className="flex items-center gap-3">
              <a
                href={embedPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-muted hover:text-finnish-blue hover:underline"
              >
                <span>{t(locale, "shareOpenPreview")}</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => void triggerCopy("embed", iframeSnippet)}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-finnish-blue hover:underline"
              >
                {copiedKey === "embed" ? (
                  <Check className="size-3.5 text-surplus" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
                <span>
                  {copiedKey === "embed"
                    ? t(locale, "shareCopied")
                    : t(locale, "shareCopyCode")}
                </span>
              </button>
            </div>
          </div>
          <pre className="overflow-x-auto rounded-[2px] border border-border bg-surface px-3 py-2 font-mono text-[11px] leading-5 break-all whitespace-pre-wrap text-ink">
            {iframeSnippet}
          </pre>
        </div>
      )}
    </div>
  );
}
