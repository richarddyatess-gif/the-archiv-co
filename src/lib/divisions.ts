export const divisions = [
  {
    id: "prints",
    number: "01",
    name: "PRINTS",
  },
  {
    id: "studios",
    number: "02",
    name: "STUDIOS",
  },
  {
    id: "designs",
    number: "03",
    name: "DESIGNS",
  },
] as const;

export type Division = (typeof divisions)[number];
