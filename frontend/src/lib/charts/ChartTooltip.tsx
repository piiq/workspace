import DOMPurify from "dompurify";
import { Fragment } from "react";
import { markerPath } from "./scene";
import type { ChartTooltip } from "./tooltip";

function TooltipSymbol({
  symbol,
}: {
  symbol: NonNullable<ChartTooltip["symbol"]>;
}) {
  const marker = symbol.marker,
    line = symbol.line,
    shape = marker?.shape ?? "square";
  return (
    <span className="workspace-chart-tooltip-symbol">
      <svg width="12" height="12" viewBox="0 0 12 12" overflow="visible">
        {line && (
          <path
            d="M0,6H12"
            fill="none"
            stroke={line.stroke}
            strokeWidth={line.strokeWidth}
            strokeOpacity={line.strokeOpacity}
            strokeDasharray={line.lineDash?.join(" ")}
            strokeDashoffset={line.lineDashOffset}
          />
        )}
        {marker && marker.enabled !== false && (
          <path
            d={markerPath(6, 6, 12, shape)}
            fill={marker.fill}
            fillOpacity={marker.fillOpacity}
            stroke={marker.stroke}
            strokeWidth={marker.strokeWidth}
            strokeOpacity={marker.strokeOpacity}
          />
        )}
      </svg>
    </span>
  );
}

export function ChartTooltipContent({
  tooltip,
  compact = false,
}: {
  tooltip: ChartTooltip;
  compact?: boolean;
}) {
  const items = tooltip.items ?? [tooltip];
  if (compact && items.length === 1 && !items[0].content) {
    const item = items[0];
    return (
      <div className="workspace-chart-tooltip-content">
        {item.title != null && (
          <div className="workspace-chart-tooltip-row">
            <span className="workspace-chart-tooltip-label">{item.title}</span>
          </div>
        )}
        {item.data?.map((row, index) => (
          <div key={index} className="workspace-chart-tooltip-row">
            {row.label == null ? (
              <span className="workspace-chart-tooltip-label">{row.value}</span>
            ) : (
              <>
                <span className="workspace-chart-tooltip-label">
                  {row.label}
                </span>{" "}
                <span className="workspace-chart-tooltip-value">
                  {row.value}
                </span>
              </>
            )}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="workspace-chart-tooltip-content">
      {tooltip.heading != null && (
        <span className="workspace-chart-tooltip-heading">
          {tooltip.heading}
        </span>
      )}
      {(tooltip.items ?? [tooltip]).map((item, index) => (
        <Fragment key={index}>
          {tooltip.items && item.heading != null && (
            <span className="workspace-chart-tooltip-heading">
              {item.heading}
            </span>
          )}
          {item.symbol && <TooltipSymbol symbol={item.symbol} />}
          {item.title != null && (
            <span className="workspace-chart-tooltip-title">{item.title}</span>
          )}
          {item.content ? (
            <div
              className="workspace-chart-tooltip-custom"
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(item.content),
              }}
            />
          ) : (
            item.data?.map((row, i) => (
              <div
                key={i}
                className={`workspace-chart-tooltip-row ${item.title == null && item.data?.length === 1 && i === 0 && item.symbol ? "workspace-chart-tooltip-row-inline" : ""}`}
              >
                {row.label != null && (
                  <span className="workspace-chart-tooltip-label">
                    {row.label}
                  </span>
                )}
                <span className="workspace-chart-tooltip-value">
                  {row.value}
                </span>
              </div>
            ))
          )}
        </Fragment>
      ))}
    </div>
  );
}
