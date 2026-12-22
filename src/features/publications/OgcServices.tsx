import { Copy, ExternalLink, FileJson } from "lucide-react";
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
  const serviceUrl = item.capabilitiesUrl ?? item.apiUrl;

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      onCopied();
    } catch {
      onCopyFailed();
    }
  }

  return (
    <li className="service-row">
      <div className="service-copy">
        <span className="service-name">{serviceName(item.service)}</span>
        <StatusBadge tone={item.status === "AVAILABLE" ? "ok" : "muted"}>
          {serviceStatus(item.status)}
        </StatusBadge>
      </div>
      <div className="service-actions">
        {serviceUrl ? (
          <IconButton label={text("copyServiceUrl")} onClick={() => void copy(serviceUrl)}>
            <Copy aria-hidden="true" size={18} />
          </IconButton>
        ) : null}
        {serviceUrl ? (
          <IconAnchor label={text("openService")} href={serviceUrl}>
            <ExternalLink aria-hidden="true" size={18} />
          </IconAnchor>
        ) : null}
        {item.collectionUrl ? (
          <IconAnchor label={text("openCollection")} href={item.collectionUrl}>
            <ExternalLink aria-hidden="true" size={18} />
          </IconAnchor>
        ) : null}
        {item.openapiUrl ? (
          <IconAnchor label={text("openOpenApi")} href={item.openapiUrl}>
            <FileJson aria-hidden="true" size={18} />
          </IconAnchor>
        ) : null}
        {item.documentationUrl ? (
          <IconAnchor label={text("openApiDocumentation")} href={item.documentationUrl}>
            <ExternalLink aria-hidden="true" size={18} />
          </IconAnchor>
        ) : null}
      </div>
    </li>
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
