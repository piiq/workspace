/*
The MIT License

Copyright (c) 2015-2025 AG GRID LTD

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
// SVG artwork from ag-grid-community@34.1.1 icon sets, Copyright AG GRID LTD, MIT.
import "./grid-icons.css";
const names = new Set([
  "pin",
  "menu",
  "filter",
  "columns",
  "grip",
  "tree-open",
  "tree-closed",
  "tree-indeterminate",
  "small-right",
  "small-down",
  "small-left",
  "tick",
  "copy",
  "csv",
  "excel",
  "group",
  "aggregation",
  "cross",
  "expanded",
  "contracted",
  "none",
  "search",
  "asc",
  "desc",
  "cut",
  "paste",
  "save",
  "chart",
  "settings",
  "linked",
  "unlinked",
  "plus",
  "cancel",
  "maximize",
  "minimize",
]);
export function gridIcon(name: string): string {
  return names.has(name)
    ? `<span aria-hidden="true" class="native-grid-icon table-icon table-icon-${name}"></span>`
    : "";
}
