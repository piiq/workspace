import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Input } from "~/components/ds/atoms/Input";
import ChevronDownIcon from "~/components/Icons/ChevronDown";
import type { ParamDefT, WidgetT } from "~/components/types";
import { useWidgetContext } from "~/components/Widget.context";
import { useShallowAppStore } from "~/lib/state/app";
import { useShallowSharedAppStore } from "~/lib/state/sharedApp";
import { cn, getEndpointParamRequestArgs, getWidgetDefinition } from "~/lib/utils";
import { useParamGroupBindings } from "./useParamGroupBindings";

const EMPTY_WIDGETS: WidgetT[] = [];
type Option = { label: string; value: string | number | boolean };

export function getRemoteParamMultiSelect(
  param: ParamDefT<"endpoint">,
  groupId: string | undefined,
  widgets: Partial<WidgetT>[],
): boolean {
  if (!param.multiSelect) return false;
  if (!groupId) return true;
  return widgets.every((widget) => {
    const definition = widget.params ? widget : getWidgetDefinition(widget);
    return (definition?.params ?? []).every((other) => {
      const key = other.type === "endpoint" ? other.groupById : other.paramName;
      return widget.paramGroups?.[key] !== groupId || other.multiSelect === true;
    });
  });
}

export function RemoteEndpointSelect({
  param,
  value,
  currentParams,
  onChange,
  toolTipMessage,
}: {
  param: ParamDefT<"endpoint">;
  value: unknown;
  currentParams: Record<string, unknown>;
  onChange: (value: string) => void;
  toolTipMessage?: ReactNode;
}) {
  const { widget, activeDashboardId, isShared } = useWidgetContext();
  const { bindings } = useParamGroupBindings();
  const localWidgets = useShallowAppStore(
    (state) => state.getTabById(activeDashboardId)?.data?.widgets ?? EMPTY_WIDGETS,
  );
  const sharedWidgets = useShallowSharedAppStore(
    (state) =>
      state.getDashboardById(activeDashboardId)?.data?.widgets ?? EMPTY_WIDGETS,
  );
  const group = bindings.find(([name]) => name === param.paramName)?.[1];
  const multiSelect = getRemoteParamMultiSelect(
    param,
    group?.id,
    isShared ? sharedWidgets : localWidgets,
  );
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = useMemo(
    () =>
      (Array.isArray(value) ? value : String(value ?? "").split(","))
        .map((item) => String(item).trim())
        .filter(Boolean),
    [value],
  );

  useEffect(() => {
    if (open) queueMicrotask(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), 250);
    return () => clearTimeout(timer);
  }, [input]);

  const { url, reqInit } = getEndpointParamRequestArgs(
    widget,
    {
      ...param,
      optionsParams: { ...param.optionsParams, [param.searchParam]: search },
    },
    currentParams,
  );
  const query = useQuery<Option[]>({
    queryKey: [url, "remote_endpoint_options", reqInit],
    queryFn: async ({ signal }) => {
      const response = await fetch(url, { ...reqInit, signal });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        const detail = typeof data?.detail === "string" ? data.detail : data?.message;
        throw new Error(
          typeof detail === "string"
            ? detail
            : "Search unavailable. Try again or enter a value.",
        );
      }
      const options = await response.json();
      if (!Array.isArray(options)) throw new Error("Search returned invalid options.");
      return options
        .filter(
          (option): option is Option =>
            option &&
            typeof option.label === "string" &&
            ["string", "number", "boolean"].includes(typeof option.value),
        )
        .slice(0, 20);
    },
    enabled: open && search.length >= 2 && search === input.trim(),
    staleTime: 5 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const options = search === input.trim() ? (query.data ?? []) : [];
  const busy =
    input.trim().length >= 2 && (search !== input.trim() || query.isFetching);

  const select = (values: string[], append = true) => {
    if (!multiSelect && values.length > 1) {
      setError("Choose one value. This field or a linked widget accepts one value.");
      return;
    }
    const next = multiSelect && append ? [...selected, ...values] : values;
    onChange([...new Set(next)].join(","));
    setInput("");
    setSearch("");
    setError("");
    if (!multiSelect) setOpen(false);
    else queueMicrotask(() => inputRef.current?.focus());
  };
  const enter = (text: string) => {
    const values = text
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (values.length) select(values);
  };
  const title = param.label ?? param.paramName;

  return (
    <DropdownMenu.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setInput("");
          setSearch("");
          setError("");
        }
      }}
    >
      <DropdownMenu.Trigger
        className="obb-parameter flex items-center justify-between gap-1 h-[20px] text-xs cursor-pointer"
        title={typeof toolTipMessage === "string" ? toolTipMessage : undefined}
        aria-label={title}
      >
        <span className="truncate">
          {selected.length ? selected.join(", ") : title}
        </span>
        <ChevronDownIcon className="h-3 w-3" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className="obb-dropdown-container z-60 rounded p-2 shadow-lg text-xs"
          style={{ width: param.style?.popupWidth ?? 360 }}
          sideOffset={5}
          align="start"
        >
          <Input
            ref={inputRef}
            size="sm"
            value={input}
            placeholder={param.allowCustom ? "Search or enter a value" : "Search"}
            aria-label={`Search ${title}`}
            onChange={(next) => {
              setInput(String(next));
              setError("");
            }}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Escape") {
                setOpen(false);
                return;
              }
              if (event.key === "Enter" && param.allowCustom) {
                event.preventDefault();
                enter(input);
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                event.currentTarget
                  .closest('[role="menu"]')
                  ?.querySelector<HTMLElement>('[role="menuitem"]')
                  ?.focus();
              }
            }}
            onPaste={(event) => {
              const text = event.clipboardData.getData("text");
              if (param.allowCustom && text.includes(",")) {
                event.preventDefault();
                enter(text);
              }
            }}
          />
          {selected.length > 0 && (
            <div
              role="group"
              className="flex flex-wrap gap-1 py-2"
              aria-label="Selected values"
            >
              {selected.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="rounded border px-1"
                  aria-label={`Remove ${item}`}
                  onClick={() =>
                    select(
                      selected.filter((entry) => entry !== item),
                      false,
                    )
                  }
                >
                  {item} ×
                </button>
              ))}
            </div>
          )}
          <div role="status" className="py-1 text-ds-text-caption">
            {error ||
              (busy
                ? "Searching…"
                : query.isError
                  ? query.error.message
                  : input.trim().length < 2
                    ? "Type at least 2 characters to search."
                    : options.length === 0
                      ? "No matches."
                      : "")}
          </div>
          <div className="max-h-[280px] overflow-auto">
            {options.map((option) => (
              <DropdownMenu.Item
                key={String(option.value)}
                className={cn(
                  "rounded px-2 py-1.5 cursor-pointer outline-none focus:bg-light-100 dark:focus:bg-dark-700",
                  selected.includes(String(option.value)) && "font-semibold",
                )}
                onSelect={(event) => {
                  event.preventDefault();
                  const item = String(option.value);
                  if (multiSelect && selected.includes(item))
                    select(
                      selected.filter((entry) => entry !== item),
                      false,
                    );
                  else select([item]);
                }}
              >
                {option.label}
              </DropdownMenu.Item>
            ))}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
