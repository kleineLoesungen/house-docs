/** What the page shows, as the part of its address behind "#". It survives reloading. */

export interface Place<View extends string> {
  view: View;
  /** Selected device, panel or cable; in the 3D view also the room. */
  id?: string;
}

export function formatPlace({ view, id }: Place<string>): string {
  return id === undefined ? `#${view}` : `#${view}/${encodeURIComponent(id)}`;
}

/** @returns undefined if the address names none of the views */
export function parsePlace<View extends string>(
  hash: string,
  views: readonly View[],
): Place<View> | undefined {
  const [name, encodedId] = hash.replace(/^#/, "").split("/");
  const view = views.find((candidate) => candidate === name);
  if (!view) return undefined;
  const id = encodedId ? decode(encodedId) : undefined;
  return id === undefined ? { view } : { view, id };
}

function decode(text: string): string | undefined {
  try {
    return decodeURIComponent(text);
  } catch {
    return undefined;
  }
}
