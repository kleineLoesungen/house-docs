/**
 * The file format. Every YAML file is checked against one of these schemas.
 * All lengths are centimetres. Plan coordinates: x to the right, y downwards, as on a printed plan.
 * `strictObject` is used everywhere so that a mistyped field is reported instead of ignored.
 */
import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);
/** Id, optionally with an actuator channel: "ACT-07" or "ACT-07/2". */
const reference = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]*(\/[1-9][0-9]*)?$/);
const wallLetter = z.string().regex(/^[A-Z]$/);
const length = z.number().positive();
const distance = z.number().min(0);
const planPoint = z.tuple([z.number(), z.number()]);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
/** Path below `assets/`, for example "textures/oak.png". The server checks it again on access. */
const assetPath = z.string().regex(/^[\w-]+(\/[\w. -]+)*\.(png|jpe?g|webp)$/i);

export const houseFileSchema = z.strictObject({ name: z.string(), note: z.string().optional() });

const openingSchema = z.strictObject({
  id,
  type: z.enum(["door", "window", "passage"]),
  room: id,
  wall: wallLetter,
  offset: distance,
  width: length,
  height: length,
  sill: distance.default(0),
});

/** A wall that ends below the ceiling, for example a parapet or the partition of a shower. */
const lowWallSchema = z.strictObject({
  /** All sides of the wall that face the room, in clockwise order, for example [E, F, G]. */
  walls: z.array(wallLetter).min(2),
  height: length,
});

const roomSchema = z.strictObject({
  id,
  name: z.string(),
  corners: z.array(planPoint).min(3).max(26),
  low_walls: z.array(lowWallSchema).default([]),
});

export const floorSchema = z.strictObject({
  id,
  name: z.string(),
  elevation: z.number(),
  height: length,
  outline: z.array(planPoint).min(3),
  rooms: z.array(roomSchema),
  openings: z.array(openingSchema).default([]),
});

export const DEVICE_TYPES = [
  "supply",
  "meter",
  "main_switch",
  "surge_protection",
  "rcd",
  "breaker",
  "rcbo",
  "fuse",
  "power_supply",
  "controller",
  "gateway",
  "actuator",
  "junction_box",
  "terminal",
  "socket",
  "data_socket",
  "switch",
  "light",
  "shutter",
  "sensor",
  "appliance",
  "other",
] as const;

/** "assumed" marks what was read from a plan or guessed instead of measured or tested. */
const certainty = z.enum(["known", "assumed"]);

/** What runs through a cable. Without an entry it follows from the type of the devices. */
const system = z.enum(["power", "network", "smart_home"]);

/**
 * "in_box": ends in a box whose cover is visible. "under_plaster": ends behind the plaster, nothing
 * is visible from the room.
 */
const mounting = z.enum(["in_box", "under_plaster"]);

const deviceFields = {
  id,
  type: z.enum(DEVICE_TYPES),
  name: z.string().optional(),
  system: system.optional(),
  mounting: mounting.optional(),
  model: z.string().optional(),
  rating: z.string().optional(),
  power_from: reference.optional(),
  power_certainty: certainty.optional(),
  controlled_by: z.array(reference).default([]),
  channels: z.number().int().positive().optional(),
  note: z.string().optional(),
  photos: z.array(assetPath).default([]),
};

const wallLocation = z.strictObject({
  room: id,
  wall: wallLetter,
  offset: distance,
  /** Missing while nobody has measured it. */
  height: distance.optional(),
  certainty: certainty.optional(),
});
/** Position on ceiling or floor, measured from the first corner of the room. */
const ceilingLocation = z.strictObject({
  room: id,
  ceiling: planPoint,
  certainty: certainty.optional(),
});
const floorLocation = z.strictObject({
  room: id,
  floor: planPoint,
  certainty: certainty.optional(),
});
const panelLocation = z.strictObject({
  panel: id,
  rail: z.number().int().positive().optional(),
  slot: z.number().int().positive().optional(),
  modules: z.number().int().positive().default(1),
});

const deviceSchema = z.strictObject({
  ...deviceFields,
  location: z.union([wallLocation, ceilingLocation, floorLocation]).optional(),
});

/** Devices inside a panel are listed with the panel, so they need no location of their own. */
const panelDeviceSchema = z.strictObject({
  ...deviceFields,
  ...panelLocation.omit({ panel: true }).shape,
});

const panelSchema = z.strictObject({
  id,
  name: z.string(),
  location: wallLocation,
  mounting: mounting.optional(),
  note: z.string().optional(),
  photos: z.array(assetPath).default([]),
  devices: z.array(panelDeviceSchema).default([]),
});

const cableSchema = z.strictObject({
  id,
  /** Device or panel. A cable between two panels stands for all its cores. */
  from: reference,
  to: reference,
  type: z.string().optional(),
  system: system.optional(),
  note: z.string().optional(),
  photos: z.array(assetPath).default([]),
  /** Only present where the path is known or can be guessed. Points are [x, y, height above floor]. */
  route: z
    .strictObject({
      floor: id,
      certainty,
      points: z.array(z.tuple([z.number(), z.number(), z.number()])).min(2),
    })
    .optional(),
});

/** Every file below `electrical/` may contain any of the three lists. */
export const electricalFileSchema = z.strictObject({
  panels: z.array(panelSchema).default([]),
  devices: z.array(deviceSchema).default([]),
  cables: z.array(cableSchema).default([]),
});

const finishSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("paint"), color }),
  z.strictObject({
    type: z.literal("stripes"),
    direction: z.enum(["vertical", "horizontal"]),
    /** Repeats from the left corner (vertical) or from the floor (horizontal). */
    stripes: z
      .array(z.strictObject({ color, width: length }))
      .min(1)
      .max(20),
  }),
  z.strictObject({ type: z.literal("image"), file: assetPath, width: length, height: length }),
]);

export const FURNITURE_TYPES = [
  "box",
  "sofa",
  "bed",
  "table",
  "chair",
  "cabinet",
  "shelf",
  "rug",
  "tv",
  "lamp",
  "plant",
  "stairs",
  "open_stairs",
  "wall_board",
  "wall_cabinet",
  "kitchen_unit",
  "drywall",
  /** Built by the user from `parts`. */
  "custom",
] as const;

const objectPartSchema = z.strictObject({
  shape: z.enum(["box", "cylinder"]).default("box"),
  /** From the left, back and lower edge of the object to those of the part. */
  position: z.tuple([distance, distance, distance]),
  /** Width, depth, height. */
  size: z.tuple([length, length, length]),
  color,
});

/** Seen from the side itself, sockets are measured from its left edge and from the floor to their middle. */
const drywallSideSchema = z.strictObject({
  finish: finishSchema.optional(),
  /** Only planned: they belong to no circuit and are not part of the electrical files. */
  sockets: z
    .array(z.strictObject({ offset: distance, height: distance }))
    .max(20)
    .default([]),
});

const furnitureFields = z.strictObject({
  type: z.enum(FURNITURE_TYPES),
  name: z.string().max(100).optional(),
  /** Centre of the piece, measured from the first corner of the room. */
  position: planPoint,
  /** Width, depth, height. */
  size: z.tuple([length, length, length]),
  /** Degrees clockwise, seen from above. At 0 the front points down on the plan. */
  rotation: z.number().default(0),
  /** Height of the underside above the floor, for example for wall cabinets. */
  lift: distance.default(0),
  color: color.optional(),
  /** Protects fixed parts such as stairs from being moved by accident in the page. */
  locked: z.boolean().default(false),
  parts: z.array(objectPartSchema).min(1).max(60).optional(),
  front: drywallSideSchema.optional(),
  back: drywallSideSchema.optional(),
});
const furnitureSchema = furnitureFields
  .refine(({ type, parts }) => (type === "custom") === (parts !== undefined), {
    path: ["parts"],
    message: "gehört genau zu Möbeln mit type: custom",
  })
  .refine(({ type, front, back }) => type === "drywall" || (!front && !back), {
    path: ["front"],
    message: "front und back gibt es nur bei type: drywall",
  });

const lookFields = {
  floor: finishSchema.optional(),
  /** "default" applies to every wall without its own entry. */
  walls: z.record(z.union([z.literal("default"), wallLetter]), finishSchema.optional()).default({}),
  furniture: z.array(furnitureSchema).max(200).default([]),
};
const variantName = z.string().trim().min(1).max(60);
const variantSchema = z.strictObject({ name: variantName, ...lookFields });

export const designFileSchema = z
  .strictObject({
    room: id,
    /** Name of the active variant, which is the one described by the fields below. */
    name: variantName.optional(),
    ...lookFields,
    /** Other ideas for the same room. */
    variants: z.array(variantSchema).max(20).default([]),
  })
  .refine(
    ({ name, variants }) => {
      const names = [name, ...variants.map((variant) => variant.name)];
      return new Set(names).size === names.length;
    },
    { path: ["variants"], message: "zwei Varianten haben denselben Namen" },
  );

export type PlanPoint = z.infer<typeof planPoint>;
export type HouseFile = z.infer<typeof houseFileSchema>;
export type Floor = z.infer<typeof floorSchema>;
export type Room = z.infer<typeof roomSchema>;
export type LowWall = z.infer<typeof lowWallSchema>;
export type Opening = z.infer<typeof openingSchema>;
export type CeilingOrFloorLocation = z.infer<typeof ceilingLocation | typeof floorLocation>;
export type WallLocation = z.infer<typeof wallLocation>;
export type ElectricalFile = z.infer<typeof electricalFileSchema>;
export type Panel = Omit<z.infer<typeof panelSchema>, "devices">;
export type Cable = z.infer<typeof cableSchema>;
export type Finish = z.infer<typeof finishSchema>;
export type FurnitureType = (typeof FURNITURE_TYPES)[number];
export type ObjectPart = z.infer<typeof objectPartSchema>;
export type Furniture = z.infer<typeof furnitureSchema>;
export type DrywallSide = z.infer<typeof drywallSideSchema>;
export type DesignFile = z.infer<typeof designFileSchema>;
export type Variant = DesignFile["variants"][number];
/** What a room looks like in one variant. */
export type RoomDesign = Omit<DesignFile, "name" | "variants">;
export type DeviceType = (typeof DEVICE_TYPES)[number];
export type System = z.infer<typeof system>;
export type Mounting = z.infer<typeof mounting>;
export type PanelLocation = z.infer<typeof panelLocation>;
export type Device = Omit<z.infer<typeof deviceSchema>, "location"> & {
  location?: z.infer<typeof deviceSchema>["location"] | PanelLocation;
};
