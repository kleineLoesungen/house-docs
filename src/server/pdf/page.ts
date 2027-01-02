/** Page size, fonts, texts and tables of the PDF. All sizes are points (1/72 inch). */
import type PDFDocument from "pdfkit";

export type Pdf = InstanceType<typeof PDFDocument>;

export const PAGE = { width: 595.28, height: 841.89 };
export const MARGIN = 36;
export const CONTENT_WIDTH = PAGE.width - 2 * MARGIN;
export const CONTENT_TOP = 72;
export const CONTENT_BOTTOM = PAGE.height - 56;
export const INK = "#2d2a3b";
export const MUTED = "#6d6570";
export const HAIR = "#cfc8c0";
export const FONT = "Helvetica";
export const BOLD_FONT = "Helvetica-Bold";

const CELL_PADDING = 3;
const TABLE_FONT_SIZE = 8;
/** The built-in fonts know the characters of Windows-1252 only. */
const KNOWN_CHARACTERS =
  /[^\u0020-\u007e\u00a0-\u00ff\u20ac\u201a-\u201e\u2018-\u201d\u2013\u2014\u2022\u2026]/gu;

export interface Column {
  title: string;
  width: number;
}

/** Names and notes come from the files of the user and may contain any character. */
export function printable(text: string): string {
  return text.replaceAll("→", ">").replaceAll(/\s+/g, " ").replaceAll(KNOWN_CHARACTERS, "?");
}

/** Writes downwards and starts a new page when something no longer fits. */
export class PageFlow {
  readonly pdf: Pdf;
  y = CONTENT_TOP;
  readonly #startPage: () => void;

  /** @param startPage adds a page with its header */
  constructor(pdf: Pdf, startPage: () => void) {
    this.pdf = pdf;
    this.#startPage = startPage;
  }

  nextPage(): void {
    this.#startPage();
    this.y = CONTENT_TOP;
  }

  ensure(height: number): void {
    if (this.y + height > CONTENT_BOTTOM) this.nextPage();
  }

  paragraph(text: string, options: { size?: number; color?: string; bold?: boolean } = {}): void {
    const { size = 9, color = INK, bold = false } = options;
    this.pdf.font(bold ? BOLD_FONT : FONT).fontSize(size);
    const content = printable(text);
    const height = this.pdf.heightOfString(content, { width: CONTENT_WIDTH });
    this.ensure(height);
    this.pdf.fillColor(color).text(content, MARGIN, this.y, { width: CONTENT_WIDTH });
    this.y += height + 4;
  }

  /** The titles of the columns are repeated on every page. */
  table(columns: Column[], rows: string[][]): void {
    const titles = columns.map(({ title }) => title);
    const headHeight = this.#rowHeight(columns, titles, BOLD_FONT);
    const [firstRow = []] = rows;
    this.ensure(headHeight + this.#rowHeight(columns, firstRow, FONT));
    this.#row(columns, titles, BOLD_FONT, headHeight);
    for (const row of rows) {
      const height = this.#rowHeight(columns, row, FONT);
      if (this.y + height > CONTENT_BOTTOM) {
        this.nextPage();
        this.#row(columns, titles, BOLD_FONT, headHeight);
      }
      this.#row(columns, row, FONT, height);
    }
  }

  #rowHeight(columns: Column[], cells: string[], font: string): number {
    this.pdf.font(font).fontSize(TABLE_FONT_SIZE);
    const heights = columns.map(({ width }, index) =>
      this.pdf.heightOfString(printable(cells[index] ?? ""), { width: width - 2 * CELL_PADDING }),
    );
    return Math.max(...heights) + 2 * CELL_PADDING;
  }

  #row(columns: Column[], cells: string[], font: string, height: number): void {
    let x = MARGIN;
    this.pdf.font(font).fontSize(TABLE_FONT_SIZE).fillColor(INK);
    columns.forEach(({ width }, index) => {
      this.pdf.text(printable(cells[index] ?? ""), x + CELL_PADDING, this.y + CELL_PADDING, {
        width: width - 2 * CELL_PADDING,
      });
      x += width;
    });
    this.y += height;
    this.pdf
      .moveTo(MARGIN, this.y)
      .lineTo(MARGIN + CONTENT_WIDTH, this.y)
      .lineWidth(0.5)
      .strokeColor(HAIR)
      .stroke();
  }
}
