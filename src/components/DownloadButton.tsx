import { Download } from "lucide-react";
import type { Locale } from "@/data";
import { t } from "@/i18n/messages";
import { downloadTextFile } from "@/lib/csv";

interface DownloadButtonProps {
  label: string;
  filename: string;
  mimeType: string;
  getContent: () => string;
  compact?: boolean;
  className?: string;
}

export function DownloadButton({
  label,
  filename,
  mimeType,
  getContent,
  compact = false,
  className = "",
}: DownloadButtonProps) {
  const handleDownload = () => {
    downloadTextFile(getContent(), filename, mimeType);
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      className={`fs-btn-secondary ${compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-xs"} ${className}`}
    >
      <Download className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

interface ExportButtonsProps {
  locale: Locale;
  csvFilename?: string;
  getCsv?: () => string;
  jsonFilename?: string;
  getJson?: () => string;
  compact?: boolean;
}

export function ExportButtons({
  locale,
  csvFilename,
  getCsv,
  jsonFilename,
  getJson,
  compact = true,
}: ExportButtonsProps) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {csvFilename && getCsv && (
        <DownloadButton
          label={t(locale, "downloadCsv")}
          filename={csvFilename}
          mimeType="text/csv;charset=utf-8;"
          getContent={getCsv}
          compact={compact}
        />
      )}
      {jsonFilename && getJson && (
        <DownloadButton
          label={t(locale, "downloadJson")}
          filename={jsonFilename}
          mimeType="application/json;charset=utf-8;"
          getContent={getJson}
          compact={compact}
        />
      )}
    </div>
  );
}
