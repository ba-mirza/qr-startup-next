export type Point = {
  id: string;
  organizationId: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  isMain: boolean;
  isActive: boolean;
};

export type PointInput = {
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
};
