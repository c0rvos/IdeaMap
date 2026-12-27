// A single outline drives the editor, toolbar previews and exported shape names.
export const SHAPES = {
  rounded: ["Rounded", "M10 1H90Q99 1 99 16V84Q99 99 90 99H10Q1 99 1 84V16Q1 1 10 1Z"],
  rectangle: ["Rectangle", "M1 1H99V99H1Z"],
  pill: ["Pill", "M26 1H74A25 49 0 0 1 74 99H26A25 49 0 0 1 26 1Z"],
  ellipse: ["Ellipse", "M1 50A49 49 0 1 1 99 50A49 49 0 1 1 1 50Z"],
  diamond: ["Diamond", "M50 1L99 50L50 99L1 50Z"],
  hexagon: ["Hexagon", "M15 1H85L99 50L85 99H15L1 50Z"],
  octagon: ["Octagon", "M15 1H85L99 25V75L85 99H15L1 75V25Z"],
  arrow: ["Arrow", "M1 14H77V1L99 50L77 99V86H1Z"],
  chevron: ["Chevron", "M1 1H82L99 50L82 99H1L17 50Z"],
  slant: ["Data", "M16 1H99L84 99H1Z"],
  speech: ["Speech", "M9 1H91Q99 1 99 14V70Q99 82 91 82H31L15 99L18 82H9Q1 82 1 70V14Q1 1 9 1Z"],
  document: ["Document", "M1 1H99V88C65 56 39 122 1 89Z"],
} as const;

export type ShapeName = keyof typeof SHAPES;
export const shapeNames = Object.keys(SHAPES) as ShapeName[];
