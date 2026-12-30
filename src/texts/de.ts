/** All German texts shown to users, in the page and on the command line. */
import type { Issue, IssueCode } from "../house/check.ts";
import type { DeviceType } from "../house/schema.ts";

export const DEVICE_TYPE_NAMES: Record<DeviceType, string> = {
  supply: "Hausanschluss",
  meter: "Zähler",
  main_switch: "Hauptschalter",
  surge_protection: "Überspannungsschutz",
  rcd: "FI-Schutzschalter",
  breaker: "Sicherung",
  rcbo: "FI/LS-Schalter",
  fuse: "Schmelzsicherung",
  power_supply: "Netzteil",
  controller: "Steuerung",
  gateway: "Gateway",
  actuator: "Aktor",
  junction_box: "Abzweigdose",
  terminal: "Klemme",
  socket: "Steckdose",
  switch: "Schalter",
  light: "Licht",
  shutter: "Rollladen",
  sensor: "Sensor",
  appliance: "Gerät",
  other: "Sonstiges",
};

const ISSUE_TEXTS: Record<IssueCode, (detail: string) => string> = {
  invalid_file: (detail) => `Datei passt nicht zum Format: ${detail}`,
  missing_file: () => "Datei fehlt.",
  duplicate_id: () => "Diese ID ist mehrfach vergeben.",
  unknown_reference: (detail) => `Verweist auf „${detail}“, das es nicht gibt.`,
  unknown_room: (detail) => `Raum „${detail}“ gibt es nicht.`,
  unknown_wall: (detail) => `Wand ${detail} gibt es in diesem Raum nicht.`,
  unknown_channel: (detail) => `Kanal „${detail}“ gibt es am Aktor nicht.`,
  missing_channel: (detail) =>
    `„${detail}“ hat mehrere Kanäle. Bitte einen angeben, z. B. „${detail}/1“.`,
  missing_asset: (detail) => `Bild „assets/${detail}“ fehlt.`,
  corners_not_clockwise: () => "Die Ecken müssen im Uhrzeigersinn angegeben sein.",
  invalid_low_wall: (detail) =>
    `Niedrige Wand ${detail}: Die Seiten müssen zusammenhängen, im Uhrzeigersinn stehen, nur einmal vorkommen und niedriger als das Geschoss sein.`,
  outside_wall: () => "Liegt außerhalb der Wandfläche.",
  outside_room: (detail) => `Liegt außerhalb von „${detail}“.`,
  opening_without_far_side: () =>
    "Hinter der Öffnung liegt weder ein Raum noch die Außenkante des Hauses.",
  duplicate_design: () => "Für diesen Raum gibt es mehrere Gestaltungsdateien.",
  chain_open: (detail) => `Die Stromkette endet bei „${detail}“ statt am Hausanschluss.`,
  chain_loop: () => "Die Stromkette läuft im Kreis.",
  no_overcurrent_protection: () => "In der Stromkette fehlt eine Sicherung.",
  no_height: () => "Die Höhe ist noch nicht gemessen.",
  no_location: () => "Die Lage ist noch nicht eingetragen.",
  cable_contradicts_chain: (detail) =>
    `Leitung passt nicht zur Stromkette (power_from: ${detail || "nicht angegeben"}).`,
  no_cable: (detail) => `Die Leitung von „${detail}“ ist noch nicht dokumentiert.`,
};

export function issueText(issue: Issue): string {
  return ISSUE_TEXTS[issue.code](issue.detail ?? "");
}

export const SEVERITY_NAMES: Record<Issue["severity"], string> = {
  error: "Fehler",
  warning: "Lücke",
};

export const CLI = {
  summary: (errors: number, warnings: number) => `${errors} Fehler, ${warnings} Lücken`,
};

export const UI = {
  loading: "Hausdaten werden geladen …",
  loadFailed: "Die Hausdaten konnten nicht geladen werden. Läuft der Server?",
  noWebGl: "Dieser Browser kann keine 3D-Ansicht darstellen (WebGL fehlt).",
  noHouse: "Eine Datei ist fehlerhaft. Das Haus wird angezeigt, sobald die Fehler behoben sind.",
  views: { rooms: "Räume", electrical: "Elektrik", issues: "Prüfung" },
  floors: "Geschoss",
  roomsHeading: "Räume",
  wholeFloor: "Ganzes Geschoss",
  layers: "Anzeigen",
  layerNames: { furniture: "Möbel", devices: "Elektrik", cables: "Leitungen" },
  topView: "Von oben",
  freeView: "Schräg",
  insideView: "Im Raum",
  walkingHint: "Ziehen: umsehen · Boden anklicken: hingehen · Tasten W A S D oder Pfeile: laufen",
  overviewHint: "Boden eines Raums anklicken, um hineinzugehen",
  search: "Suchen",
  searchPlaceholder: "Steckdose, Raum, ID …",
  noResults: "Nichts gefunden.",
  moreResults: (count: number) => `${count} weitere – Suche eingrenzen`,
  close: "Schließen",
  details: {
    type: "Art",
    model: "Modell",
    rating: "Nennwert",
    room: "Raum",
    position: "Lage",
    panel: "Verteiler",
    note: "Notiz",
    chain: "Weg zum Hausanschluss",
    feeds: "Versorgt",
    controlledBy: "Gesteuert von",
    controls: "Steuert",
    cables: "Leitungen",
    photos: "Fotos",
    channel: (channel: number) => `Kanal ${channel}`,
    onWall: (wall: string, offset: number, height: number | undefined) =>
      `Wand ${wall}, ${offset} cm von links, ${height === undefined ? "Höhe unbekannt" : `${height} cm hoch`}`,
    assumed: "geschätzt",
    onCeiling: "Decke",
    onFloor: "Boden",
    chainOpen: "Kette endet hier, der Rest ist nicht dokumentiert.",
    from: "Von",
    to: "Nach",
    cableType: "Leitungstyp",
    route: "Verlauf",
    show: "Im Raum zeigen",
  },
  cable: "Leitung",
  certainty: { known: "bekannt", assumed: "vermutet", none: "nicht eingetragen" },
  safety: "Ersetzt keine Messung: vor Bohren oder Arbeiten an der Anlage immer prüfen.",
  panelsHeading: "Verteiler",
  circuitsHeading: "Stromkreise",
  terminalsHeading: "Klemmen",
  rail: (rail: number) => `Reihe ${rail}`,
  notPlaced: "Ohne Einbauplatz",
  withoutPower: "ohne Strom",
  circuitEmpty: "Keine Verbraucher eingetragen.",
  deviceCount: (count: number) => (count === 1 ? "1 Verbraucher" : `${count} Verbraucher`),
  issuesNone: "Keine Fehler und keine Lücken gefunden.",
};
