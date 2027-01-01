/** Decides which device a click means. */
import { type Intersection, type Raycaster, Vector3 } from "three";

/** Devices closer together than this compete for a click. */
const SAME_PLACE_M = 0.3;

/**
 * The areas that react to a click are larger than the devices and overlap at double sockets.
 * Among those at about the same distance, the one whose middle is closest to the pointer wins.
 */
export function bestAimed(raycaster: Raycaster, hits: Intersection[]): Intersection | undefined {
  const nearest = hits[0]?.distance ?? 0;
  const missedBy = ({ object }: Intersection): number =>
    raycaster.ray.distanceSqToPoint(object.getWorldPosition(new Vector3()));
  return hits
    .filter(({ distance }) => distance <= nearest + SAME_PLACE_M)
    .sort((a, b) => missedBy(a) - missedBy(b))[0];
}
