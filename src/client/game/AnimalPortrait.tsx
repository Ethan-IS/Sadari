import type { Animal } from '../../shared/daily';
import zodiac from '../art/zodiac.webp';

const CELL_WIDTH = 362;
const ATLAS_WIDTH = 1448;
const ATLAS_HEIGHT = 1086;

// Coordinates in the original illustration. The lower gutter sits above the
// dog's ears, so it is a few pixels higher than an even three-way split.
const rows = [
  { top: 0, height: 362, animals: ['rat', 'ox', 'tiger', 'rabbit'] },
  { top: 362, height: 355, animals: ['dragon', 'snake', 'horse', 'goat'] },
  { top: 717, height: 369, animals: ['monkey', 'rooster', 'dog', 'pig'] },
];

const viewBoxes: Readonly<Record<string, string | undefined>> =
  Object.fromEntries(
    rows.flatMap(({ top, height, animals }) =>
      animals.map((id, col) => [
        id,
        `${col * CELL_WIDTH} ${top} ${CELL_WIDTH} ${height}`,
      ])
    )
  );

type AnimalPortraitProps = {
  animal: Animal | undefined;
  size: number;
  x?: number;
  y?: number;
};

export const AnimalPortrait = ({ animal, size, x, y }: AnimalPortraitProps) => {
  const viewBox = animal && viewBoxes[animal.id];
  if (!viewBox) return null;

  return (
    <svg
      aria-hidden="true"
      className="inline-block shrink-0 align-[-0.2em]"
      height={size}
      overflow="hidden"
      pointerEvents="none"
      viewBox={viewBox}
      width={size}
      x={x}
      y={y}
    >
      <image href={zodiac} width={ATLAS_WIDTH} height={ATLAS_HEIGHT} />
    </svg>
  );
};
