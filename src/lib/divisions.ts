export const divisions = [
  {
    id: "prints",
    number: "01",
    name: "PRINTS",
    category: "ART FOR YOUR SPACE",
    summary: "Original artwork, made to be lived with.",
    introduction:
      "A home for original artwork, expressive colour and prints made to bring a little more feeling to your space.",
    details: "Art prints / Collections / Editions",
  },
  {
    id: "studios",
    number: "02",
    name: "STUDIOS",
    category: "MADE PERSONAL",
    summary: "Thoughtful artwork, made for you.",
    introduction:
      "Personal stories, translated into artwork. Explore a more considered approach to bespoke digital illustration.",
    details: "Digital artwork / Illustration / Commissions",
  },
  {
    id: "designs",
    number: "03",
    name: "DESIGNS",
    category: "IDENTITY WITH INTENTION",
    summary: "Distinctive identities for distinctive ideas.",
    introduction:
      "A design practice creating thoughtful visual identities for people with something to say.",
    details: "Brand identity / Logo design / Creative direction",
  },
] as const;

export type Division = (typeof divisions)[number];
