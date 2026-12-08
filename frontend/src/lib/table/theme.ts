import "./theme.css";
import { darkThemeParameters } from "./theme-dark";
import { lightThemeParameters } from "./theme-light";
import type {
  TableIconSet,
  TableTheme,
  TableThemeMode,
  TableThemeParams,
  TableThemeValue,
} from "./theme-types";
import { workspaceThemeDefaults } from "./theme-workspace";

export type {
  TableIconSet,
  TableTheme,
  TableThemeMode,
  TableThemeParams,
  TableThemeValue,
} from "./theme-types";

const parameterDefaults = { dark: darkThemeParameters, light: lightThemeParameters };
export const getDefaultTableThemeParams = (
  mode: TableThemeMode = "dark",
): TableThemeParams => structuredClone(workspaceThemeDefaults[mode]);
export const defaultTheme = (mode: TableThemeMode = "dark"): TableTheme => ({
  mode,
  iconSet: "iconSetAlpine",
  params: getDefaultTableThemeParams(mode),
});
const kebab = (value: string) =>
  value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const variable = (key: string) => `var(--table-${kebab(key)})`;
const length = (value: string | number) =>
  typeof value === "number" ? `${value}px` : value;
function cssValue(
  key: string,
  value: TableThemeValue,
  params: Record<string, TableThemeValue>,
): string {
  if (value == null) return "";
  if (Array.isArray(value))
    return value
      .map((part) => (/\s/.test(part) ? JSON.stringify(part) : part))
      .join(",");
  if (typeof value === "string") return value;
  if (typeof value === "number")
    return /(?:Scale|Ratio|Opacity|Weight)$/.test(key)
      ? String(value)
      : key.endsWith("Duration")
        ? `${value}s`
        : length(value);
  if (typeof value === "boolean")
    return key.endsWith("Border")
      ? value
        ? `solid ${variable("borderWidth")} ${variable("borderColor")}`
        : "none"
      : String(value);
  const entry = value as Exclude<
    TableThemeValue,
    string | number | boolean | null | undefined | readonly string[]
  >;
  if (entry.calc)
    return `calc(${entry.calc.replace(/\b[a-zA-Z][\w]*\b/g, (part) => (Object.hasOwn(params, part) ? variable(part) : part))})`;
  if (entry.svg) return `url("data:image/svg+xml,${encodeURIComponent(entry.svg)}")`;
  if (entry.ref) {
    const referenced = variable(entry.ref);
    return entry.mix == null
      ? referenced
      : `color-mix(in srgb, ${entry.onto ? variable(entry.onto) : "transparent"}, ${referenced} ${entry.mix * 100}%)`;
  }
  if (key.endsWith("Shadow"))
    return `${length(entry.offsetX ?? 0)} ${length(entry.offsetY ?? 0)} ${length(entry.radius ?? 0)} ${length(entry.spread ?? 0)} ${cssValue("shadowColor", entry.color ?? { ref: "borderColor" }, params)}`;
  if (key.endsWith("Border"))
    return `${entry.style ?? "solid"} ${entry.width == null ? variable("borderWidth") : length(entry.width)} ${cssValue("borderColor", entry.color ?? { ref: "borderColor" }, params)}`;
  throw new Error(`Unsupported table theme value for ${key}.`);
}
const themes = new WeakMap<HTMLElement, TableTheme>();
const savedThemes = new Map<TableThemeMode, { saved: unknown; theme: TableTheme }>();
type SavedThemeStore = {
  getState: () => Partial<
    Record<
      TableThemeMode,
      {
        tableTheme?: {
          iconSet?: TableIconSet;
          params: TableThemeParams;
        } | null;
      }
    >
  >;
  subscribe: (listener: () => void) => () => void;
};
let savedThemeStore: SavedThemeStore | undefined;
export function registerTableThemeStore(store: SavedThemeStore) {
  savedThemeStore = store;
  savedThemes.clear();
}
function requireSavedThemeStore(): SavedThemeStore {
  if (!savedThemeStore)
    throw new Error(
      "Workspace saved table themes must be registered before reading or observing them.",
    );
  return savedThemeStore;
}
const currentMode = (): TableThemeMode =>
  document.documentElement.dataset.theme === "light"
    ? "light"
    : document.documentElement.classList.contains("dark") ||
        document.documentElement.dataset.theme === "dark"
      ? "dark"
      : "light";
export function savedTableTheme(mode: TableThemeMode): TableTheme {
  const saved = requireSavedThemeStore().getState()[mode]?.tableTheme;
  const previous = savedThemes.get(mode);
  if (previous && previous.saved === saved) return previous.theme;
  const result: TableTheme = {
    mode,
    iconSet: saved?.iconSet ?? "iconSetAlpine",
    params: { ...getDefaultTableThemeParams(mode), ...saved?.params },
  };
  savedThemes.set(mode, { saved, theme: result });
  return result;
}
export function applyTableTheme(element: HTMLElement, theme: TableTheme): () => void {
  const mode = theme.mode ?? currentMode();
  const params = {
    ...parameterDefaults[mode],
    ...workspaceThemeDefaults[mode],
    ...theme.params,
  };
  const previous = new Map<string, string>();
  const wasThemed = element.classList.contains("workspace-table-theme");
  const previousMode = element.dataset.tableTheme;
  const previousIcons = element.dataset.tableIconSet;
  for (const [key, value] of Object.entries(params)) {
    const property = `--table-${kebab(key)}`;
    previous.set(property, element.style.getPropertyValue(property));
    const resolved = cssValue(key, value, params);
    if (resolved) element.style.setProperty(property, resolved);
  }
  element.classList.add("workspace-table-theme");
  element.dataset.tableTheme = mode;
  element.dataset.tableIconSet = theme.iconSet ?? "iconSetAlpine";
  themes.set(element, theme);
  return () => {
    for (const [property, value] of previous)
      if (value) element.style.setProperty(property, value);
      else element.style.removeProperty(property);
    if (!wasThemed) element.classList.remove("workspace-table-theme");
    if (previousMode) element.dataset.tableTheme = previousMode;
    else delete element.dataset.tableTheme;
    if (previousIcons) element.dataset.tableIconSet = previousIcons;
    else delete element.dataset.tableIconSet;
    themes.delete(element);
  };
}
export function tableThemeForElement(source: HTMLElement): TableTheme {
  for (let node: HTMLElement | null = source; node; node = node.parentElement) {
    const theme = themes.get(node);
    if (theme) return theme;
  }
  return savedTableTheme(currentMode());
}
export function inheritTableTheme(
  element: HTMLElement,
  source: HTMLElement,
): () => void {
  return applyTableTheme(element, tableThemeForElement(source));
}
export function observeSavedTableTheme(element: HTMLElement): () => void {
  let remove = () => {};
  let previous: TableTheme | undefined;
  const update = () => {
    const theme = savedTableTheme(currentMode());
    if (theme === previous) return;
    remove();
    remove = applyTableTheme(element, theme);
    previous = theme;
  };
  update();
  const unsubscribe = requireSavedThemeStore().subscribe(update);
  const observer = new MutationObserver(update);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });
  return () => {
    unsubscribe();
    observer.disconnect();
    remove();
  };
}
