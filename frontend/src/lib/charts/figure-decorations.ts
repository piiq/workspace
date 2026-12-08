import { font } from "./figure-style";
import type { ChartModel } from "./types";

export function decorateFigureLayout(
  model: ChartModel,
  layout: Record<string, any>,
  size: { width: number; height: number },
) {
  const options = model.options!;
  const legend = options.legend;
  const vertical = ["left", "right"].includes(legend.position);
  layout.legend = {
    orientation: vertical ? "v" : "h",
    x: legend.position === "left" ? 0 : legend.position === "right" ? 1 : 0.5,
    y: legend.position === "bottom" ? -0.12 : legend.position === "top" ? 1.1 : 1,
    xanchor:
      legend.position === "left"
        ? "right"
        : legend.position === "right"
          ? "left"
          : "center",
    yanchor:
      legend.position === "bottom"
        ? "top"
        : legend.position === "top"
          ? "bottom"
          : "top",
    font: font(legend.font),
    tracegroupgap: legend.spacing,
    itemsizing: "constant",
    itemwidth: legend.markerSize + legend.markerPadding + 30,
    bgcolor: "rgba(0,0,0,0)",
  };
  if (options.title.enabled && options.title.text)
    layout.title = {
      text: options.title.text,
      font: font(options.title.font),
      x: 0.5,
      xanchor: "center",
      y: 1,
    };
  if (options.subtitle.enabled && options.subtitle.text)
    layout.annotations = [
      {
        text: options.subtitle.text,
        font: font(options.subtitle.font),
        xref: "paper",
        yref: "paper",
        x: 0.5,
        y: 1.04,
        showarrow: false,
        xanchor: "center",
        yanchor: "bottom",
      },
    ];
  if (options.backgroundImage?.enabled && options.backgroundImage.url) {
    const image = options.backgroundImage;
    layout.images = [
      {
        source: image.url,
        xref: "paper",
        yref: "paper",
        x:
          (image.left ??
            (image.right !== undefined
              ? size.width - image.right - (image.width ?? 50)
              : size.width / 2)) / size.width,
        y:
          1 -
          (image.top ??
            (image.bottom !== undefined
              ? size.height - image.bottom - (image.height ?? 50)
              : size.height / 2)) /
            size.height,
        sizex: (image.width ?? 50) / size.width,
        sizey: (image.height ?? 50) / size.height,
        opacity: image.opacity ?? 1,
        layer: "below",
        sizing: "contain",
      },
    ];
  }
}
