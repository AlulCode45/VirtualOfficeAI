export interface OfficeZone {
  zoneId: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floorColor: string;
  accentColor: string;
}

export interface OfficePropPlacement {
  id: string;
  file: string;
  x: number;
  y: number;
  scale: number;
  layer?: "back" | "main";
  zBoost?: number;
}

export interface OfficeMap {
  mapId: string;
  name: string;
  width: number;
  height: number;
  zones: OfficeZone[];
  props: OfficePropPlacement[];
}
