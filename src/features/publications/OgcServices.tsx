import { BookOpen, Copy, ExternalLink, FileJson, Globe, Layers, MoreHorizontal } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconAnchor, IconButton } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { text } from "../../i18n/messages.ts";
import type { OgcService } from "./api.ts";

export function OgcServiceList({
  items,
  onCopied,
  onCopyFailed,
}: {
  items: OgcService[];
  onCopied: () => void;
  onCopyFailed: () => void;
}) {
  return (
    <ul className="service-list">
      {items.map((item) => (
        <OgcServiceRow
          key={item.service}
          item={item}
          onCopied={onCopied}
          onCopyFailed={onCopyFailed}
        />
      ))}
    </ul>
  );
}

function OgcServiceRow({
  item,
  onCopied,
  onCopyFailed,
}: {
  item: OgcService;
  onCopied: () => void;
  onCopyFailed: () => void;
}) {
  const capabilities = item.service !== "OGC_API_FEATURES";
  const serviceUrl = item.capabilitiesUrl ?? item.apiUrl;

  return (
    <li className="service-row">
      <div className="service-copy">
        <span className="service-name">{serviceName(item.service)}</span>
        <StatusBadge tone={item.status === "AVAILABLE" ? "ok" : "muted"}>
          {serviceStatus(item.status)}
        </StatusBadge>
      </div>
      <div className="service-actions">
        {capabilities && serviceUrl ? (
          <>
            <CopyButton
              label={copyLabel(item.service)}
              url={serviceUrl}
              onCopied={onCopied}
              onCopyFailed={onCopyFailed}
            />
            <IconAnchor label={openCapabilitiesLabel(item.service)} href={serviceUrl}>
              <ExternalLink aria-hidden="true" size={18} />
            </IconAnchor>
          </>
        ) : null}
        {item.service === "OGC_API_FEATURES" ? (
          <OgcApiActions item={item} onCopied={onCopied} onCopyFailed={onCopyFailed} />
        ) : null}
      </div>
    </li>
  );
}

function OgcApiActions({
  item,
  onCopied,
  onCopyFailed,
}: {
  item: OgcService;
  onCopied: () => void;
  onCopyFailed: () => void;
}) {
  const extras = ogcExtras(item);
  return (
    <>
      {item.documentationUrl ? (
        <IconAnchor label={text("openApiDocumentation")} href={item.documentationUrl}>
          <BookOpen aria-hidden="true" size={18} />
        </IconAnchor>
      ) : null}
      {item.collectionUrl ? (
        <IconAnchor label={text("openCollection")} href={item.collectionUrl}>
          <Layers aria-hidden="true" size={18} />
        </IconAnchor>
      ) : null}
      {!item.documentationUrl && !item.collectionUrl && item.apiUrl ? (
        <IconAnchor label={text("openOgcApi")} href={item.apiUrl}>
          <Globe aria-hidden="true" size={18} />
        </IconAnchor>
      ) : null}
      {extras.length > 0 ? (
        <ActionMenu label={text("ogcApiMoreActions")}>
          {item.apiUrl && (item.documentationUrl || item.collectionUrl) ? (
            <IconAnchor label={text("openOgcApi")} href={item.apiUrl}>
              <Globe aria-hidden="true" size={18} />
            </IconAnchor>
          ) : null}
          {item.openapiUrl ? (
            <IconAnchor label={text("openOpenApi")} href={item.openapiUrl}>
              <FileJson aria-hidden="true" size={18} />
            </IconAnchor>
          ) : null}
          {item.apiUrl ? (
            <CopyButton
              label={text("copyOgcApiUrl")}
              url={item.apiUrl}
              onCopied={onCopied}
              onCopyFailed={onCopyFailed}
            />
          ) : null}
        </ActionMenu>
      ) : null}
    </>
  );
}

function ogcExtras(item: OgcService): string[] {
  const extras: string[] = [];
  if (item.apiUrl && (item.documentationUrl || item.collectionUrl)) {
    extras.push("api");
  }
  if (item.openapiUrl) {
    extras.push("openapi");
  }
  if (item.apiUrl) {
    extras.push("copy");
  }
  return extras;
}

export function ActionMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    function close(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="action-menu" ref={root}>
      <IconButton
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontal aria-hidden="true" size={18} />
      </IconButton>
      {open ? (
        <div className="action-menu-list" id={menuId} role="menu">
          {children}
        </div>
      ) : null}
    </div>
  );
}

function CopyButton({
  label,
  url,
  onCopied,
  onCopyFailed,
}: {
  label: string;
  url: string;
  onCopied: () => void;
  onCopyFailed: () => void;
}) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      onCopied();
    } catch {
      onCopyFailed();
    }
  }

  return (
    <IconButton label={label} onClick={() => void copy()}>
      <Copy aria-hidden="true" size={18} />
    </IconButton>
  );
}

function serviceName(service: string): string {
  if (service === "WMS") {
    return text("publicationWms");
  }
  if (service === "WFS") {
    return text("publicationWfs");
  }
  if (service === "WMTS") {
    return text("publicationWmts");
  }
  return text("publicationOgcApi");
}

function copyLabel(service: string): string {
  if (service === "WMS") {
    return text("copyWms");
  }
  if (service === "WFS") {
    return text("copyWfs");
  }
  if (service === "WMTS") {
    return text("copyWmts");
  }
  return text("copyOgcApiUrl");
}

function openCapabilitiesLabel(service: string): string {
  if (service === "WMS") {
    return text("openWmsCapabilities");
  }
  if (service === "WFS") {
    return text("openWfsCapabilities");
  }
  return text("openWmtsCapabilities");
}

function serviceStatus(status: string): string {
  if (status === "AVAILABLE") {
    return text("ogcAvailable");
  }
  if (status === "LAYER_NOT_ANNOUNCED") {
    return text("ogcLayerMissing");
  }
  if (status === "UNAUTHORIZED") {
    return text("ogcUnauthorized");
  }
  if (status === "TEMPORARY_ERROR") {
    return text("ogcTemporary");
  }
  if (status === "UNEXPECTED") {
    return text("ogcUnexpected");
  }
  return text("ogcUnavailable");
}
