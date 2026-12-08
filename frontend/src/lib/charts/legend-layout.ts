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
// Grid placement follows the original MIT legend layout, independently of chart rendering.
export type LegendBox = { width: number; height: number };
type Dimension = {
  max: number;
  fn: (box: LegendBox) => number;
  padding: number;
};
export type LegendPage = {
  columns: {
    indices: number[];
    bboxes: LegendBox[];
    columnWidth: number;
    columnHeight: number;
  }[];
  startIndex: number;
  endIndex: number;
  pageWidth: number;
  pageHeight: number;
};
export function legendGridLayout({
  orientation,
  bboxes,
  maxHeight,
  maxWidth,
  itemPaddingY,
  itemPaddingX,
}: {
  orientation: "horizontal" | "vertical";
  bboxes: LegendBox[];
  maxHeight: number;
  maxWidth: number;
  itemPaddingY: number;
  itemPaddingX: number;
}): { pages: LegendPage[]; maxPageWidth: number; maxPageHeight: number } {
  const horizontal = orientation === "horizontal",
    primary: Dimension = {
      max: horizontal ? maxWidth : maxHeight,
      fn: horizontal ? (box) => box.width : (box) => box.height,
      padding: horizontal ? itemPaddingX : itemPaddingY,
    },
    secondary: Dimension = {
      max: horizontal ? maxHeight : maxWidth,
      fn: horizontal ? (box) => box.height : (box) => box.width,
      padding: horizontal ? itemPaddingY : itemPaddingX,
    },
    rawPages: number[][][] = [];
  let processed = 0;
  while (processed < bboxes.length) {
    const remaining = bboxes.slice(processed);
    let sum = 0,
      starting = remaining.length;
    for (const [index, box] of remaining.entries()) {
      sum += primary.fn(box) + primary.padding;
      if (sum > primary.max) {
        starting =
          remaining.length / index < 2
            ? Math.ceil(remaining.length / 2)
            : index;
        break;
      }
    }
    let result: number[][] | undefined;
    for (const guess of Array.from(
      { length: starting },
      (_, index) => starting - index,
    )) {
      const page: number[][] = [],
        maxima: number[] = [];
      let sumSecondary = 0,
        maxSecondary = 0,
        current: number[] = [],
        failed = false;
      for (const [index, box] of remaining.entries()) {
        const at = index % guess;
        if (at === 0) {
          sumSecondary += maxSecondary;
          maxSecondary = 0;
          if (current.length) page.push(current);
          current = [];
        }
        maxima[at] = Math.max(
          maxima[at] ?? 0,
          primary.fn(box) + primary.padding,
        );
        maxSecondary = Math.max(
          maxSecondary,
          secondary.fn(box) + secondary.padding,
        );
        if (sumSecondary + maxSecondary > secondary.max) {
          current = [];
          break;
        }
        if (maxima.reduce((total, value) => total + value, 0) > primary.max) {
          failed = true;
          break;
        }
        current.push(processed + index);
      }
      if (failed) continue;
      if (current.length) page.push(current);
      if (page.length) {
        result = page;
        break;
      }
    }
    if (!result) break;
    processed += result.length * result[0].length;
    rawPages.push(result);
  }
  const pages = rawPages.map((rows) => {
    const indices = horizontal
      ? rows[0].map((_, index) =>
          rows.flatMap((row) => (row[index] === undefined ? [] : [row[index]])),
        )
      : rows;
    const columns = indices.map((indices) => {
      const boxes = indices.map((index) => bboxes[index]);
      return {
        indices,
        bboxes: boxes,
        columnHeight: Math.ceil(
          boxes.reduce((sum, box) => sum + box.height + itemPaddingY, 0),
        ),
        columnWidth: Math.ceil(
          Math.max(...boxes.map((box) => box.width + itemPaddingX)),
        ),
      };
    });
    return {
      columns,
      startIndex: indices[0][0],
      endIndex: Math.max(...indices.flat()),
      pageWidth: columns.reduce((sum, column) => sum + column.columnWidth, 0),
      pageHeight: Math.max(...columns.map((column) => column.columnHeight)),
    };
  });
  return {
    pages,
    maxPageWidth: Math.max(0, ...pages.map((page) => page.pageWidth)),
    maxPageHeight: Math.max(0, ...pages.map((page) => page.pageHeight)),
  };
}
