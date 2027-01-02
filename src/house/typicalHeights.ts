/** Where things are drawn while their real height is unknown. The page then says so. */
import type { DeviceType } from "./schema.ts";

const TYPICAL_HEIGHTS_CM: Partial<Record<DeviceType, number>> = {
  socket: 30,
  data_socket: 30,
  switch: 105,
  light: 200,
  shutter: 220,
};
const OTHER_TYPICAL_HEIGHT_CM = 30;
export const TYPICAL_PANEL_HEIGHT_CM = 120;

export function typicalHeightOf(type: DeviceType): number {
  return TYPICAL_HEIGHTS_CM[type] ?? OTHER_TYPICAL_HEIGHT_CM;
}
