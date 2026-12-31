/** What is being edited in the current room. */
export type Selection =
  /** "floor", "default" for all walls without own finish, or a wall letter */
  { kind: "surface"; surface: string } | { kind: "piece"; index: number };
