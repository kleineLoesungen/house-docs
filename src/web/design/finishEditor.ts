/** Form for one surface: paint, stripes or image. */
import type { Finish } from "../../house/schema.ts";
import { UI } from "../../texts/de.ts";
import { button, choiceButtons, element } from "../dom.ts";
import { isFolderNotWritable, RequestError, uploadTexture } from "./api.ts";
import { colorInput, field, numberInput, selectInput } from "./fields.ts";

type Stripes = Extract<Finish, { type: "stripes" }>;
type Image = Extract<Finish, { type: "image" }>;
type Kind = Finish["type"] | "none";

const TEXTS = UI.design;
const DEFAULT_COLOR = "#f1ede4";
const SECOND_COLOR = "#a9bcae";
const DEFAULT_STRIPE_CM = 20;
const DEFAULT_IMAGE_WIDTH_CM = 60;
const MAX_STRIPES = 20;

export interface FinishEditorOptions {
  finish: Finish | undefined;
  /** Text for "no own finish", depending on the surface. */
  noneLabel: string;
  textures: string[];
  /** The form stays as it is, for example while typing. */
  onInput: (finish: Finish) => void;
  /** The form has to be built again because other fields are needed. */
  onRestructure: (finish: Finish | undefined) => void;
  /** A new image is on the server. */
  onUploaded: (file: string) => void;
}

export function renderFinishEditor(options: FinishEditorOptions): HTMLElement {
  const { finish, noneLabel, textures, onRestructure } = options;
  const kinds: { value: Kind; label: string }[] = [
    { value: "none", label: noneLabel },
    { value: "paint", label: TEXTS.paint },
    { value: "stripes", label: TEXTS.stripes },
    { value: "image", label: TEXTS.image },
  ];
  const kindButtons = choiceButtons(kinds, (kind) => {
    if (kind === (finish?.type ?? "none")) return;
    if (kind === "image") void chooseTexture(textures[0], onRestructure);
    else onRestructure(startFinish(kind, colorOf(finish)));
  });
  kindButtons.setActive(finish?.type ?? "none");
  return element("div", "stack", kindButtons.node, ...renderFields(options), renderUpload(options));
}

function renderFields(options: FinishEditorOptions): HTMLElement[] {
  const { finish, onInput } = options;
  switch (finish?.type) {
    case undefined:
      return [];
    case "paint": {
      const onColor = (color: string): void => onInput({ type: "paint", color });
      return [field(TEXTS.color, colorInput(finish.color, TEXTS.color, onColor))];
    }
    case "stripes":
      return renderStripes(finish, options);
    case "image":
      return renderImage(finish, options);
  }
}

function renderStripes(finish: Stripes, options: FinishEditorOptions): HTMLElement[] {
  // Fields report one after the other while the form stays, so the latest state is kept here.
  let current = finish;
  const changeStripe = (index: number, change: Partial<Stripes["stripes"][number]>): void => {
    const stripes = current.stripes.map((stripe, position) =>
      position === index ? { ...stripe, ...change } : stripe,
    );
    current = { ...current, stripes };
    options.onInput(current);
  };
  const rows = finish.stripes.map((stripe, index) =>
    element(
      "div",
      "stripe",
      colorInput(stripe.color, TEXTS.stripeColor(index + 1), (color) =>
        changeStripe(index, { color }),
      ),
      labelled(
        TEXTS.stripeWidth(index + 1),
        numberInput({
          value: stripe.width,
          min: 0.5,
          step: 0.5,
          onInput: (width) => changeStripe(index, { width }),
        }),
      ),
      finish.stripes.length > 1
        ? labelled(
            TEXTS.removeStripe(index + 1),
            button("×", () =>
              options.onRestructure({ ...current, stripes: current.stripes.toSpliced(index, 1) }),
            ),
          )
        : undefined,
    ),
  );
  const direction = selectInput(
    [
      { value: "vertical", label: TEXTS.vertical },
      { value: "horizontal", label: TEXTS.horizontal },
    ],
    finish.direction,
    (value) => {
      current = { ...current, direction: value };
      options.onInput(current);
    },
  );
  const add = button(TEXTS.addStripe, () => {
    const stripe = { color: DEFAULT_COLOR, width: DEFAULT_STRIPE_CM };
    options.onRestructure({ ...current, stripes: [...current.stripes, stripe] });
  });
  add.disabled = finish.stripes.length >= MAX_STRIPES;
  return [
    field(TEXTS.direction, direction),
    element("div", "stack", ...rows),
    add,
    element("p", "muted", TEXTS.stripesHint),
  ];
}

function renderImage(finish: Image, options: FinishEditorOptions): HTMLElement[] {
  let current = finish;
  const change = (size: Partial<Image>): void => {
    current = { ...current, ...size };
    options.onInput(current);
  };
  const images = options.textures.map((file) => {
    const picture = element("img", "");
    picture.src = textureUrl(file);
    picture.alt = file.replace(/^textures\//, "");
    const choose = button(picture, () => chooseTexture(file, options.onRestructure), "texture");
    choose.ariaPressed = String(file === finish.file);
    choose.title = picture.alt;
    return choose;
  });
  const size = (key: "width" | "height") =>
    numberInput({ value: finish[key], min: 1, onInput: (value) => change({ [key]: value }) });
  return [
    element("div", "textures", ...images),
    element(
      "div",
      "fields",
      field(TEXTS.imageWidth, size("width")),
      field(TEXTS.imageHeight, size("height")),
    ),
    element("p", "muted", TEXTS.imageHint),
  ];
}

function renderUpload({ onUploaded, onRestructure }: FinishEditorOptions): HTMLElement {
  const input = element("input", "");
  input.type = "file";
  input.accept = "image/*";
  const status = element("p", "muted");
  status.role = "status";
  input.addEventListener("change", async () => {
    const image = input.files?.[0];
    if (!image) return;
    input.disabled = true;
    status.textContent = TEXTS.uploading;
    try {
      const file = await uploadTexture(image);
      onUploaded(file);
      await chooseTexture(file, onRestructure);
    } catch (cause) {
      console.error("Uploading the image failed", cause);
      status.textContent = uploadErrorText(cause);
      input.disabled = false;
    }
  });
  return element("div", "stack", field(TEXTS.upload, input), status);
}

function uploadErrorText(cause: unknown): string {
  if (isFolderNotWritable(cause)) return TEXTS.uploadNotWritable;
  return cause instanceof RequestError ? TEXTS.uploadRefused : TEXTS.uploadUnreadable;
}

/** Uses the proportions of the image, so that it is not distorted. */
async function chooseTexture(
  file: string | undefined,
  onChosen: (finish: Finish) => void,
): Promise<void> {
  if (file === undefined) return;
  const picture = document.createElement("img");
  picture.src = textureUrl(file);
  await picture.decode();
  const height = (DEFAULT_IMAGE_WIDTH_CM * picture.naturalHeight) / picture.naturalWidth;
  onChosen({
    type: "image",
    file,
    width: DEFAULT_IMAGE_WIDTH_CM,
    height: Math.max(1, Math.round(height)),
  });
}

function textureUrl(file: string): string {
  return `/files/${file.split("/").map(encodeURIComponent).join("/")}`;
}

function startFinish(kind: "none" | "paint" | "stripes", color: string): Finish | undefined {
  switch (kind) {
    case "none":
      return undefined;
    case "paint":
      return { type: "paint", color };
    case "stripes":
      return {
        type: "stripes",
        direction: "vertical",
        stripes: [
          { color, width: DEFAULT_STRIPE_CM },
          { color: SECOND_COLOR, width: DEFAULT_STRIPE_CM },
        ],
      };
  }
}

function colorOf(finish: Finish | undefined): string {
  if (finish?.type === "paint") return finish.color;
  if (finish?.type === "stripes") return finish.stripes[0]?.color ?? DEFAULT_COLOR;
  return DEFAULT_COLOR;
}

function labelled<T extends HTMLElement>(label: string, node: T): T {
  node.ariaLabel = label;
  node.title = label;
  return node;
}
