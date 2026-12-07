export interface CellCoord {
  r: number;
  c: number;
}

export interface FlowPair {
  colorIndex: number;
  color: string;
  start: CellCoord;
  end: CellCoord;
  solution: CellCoord[];
}

export interface FlowLevel {
  levelNumber: number;
  size: number;
  pairs: FlowPair[];
}

export const FLOW_COLORS = [
  '#ef4444', // Red
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#a855f7', // Purple
  '#06b6d4', // Cyan
  '#f43f5e', // Rose
];

type RawTemplate = {
  size: number;
  paths: [number, number][][];
};

const BASE_TEMPLATES: RawTemplate[] = [
  // 5x5 - 4 pairs
  {
    size: 5,
    paths: [
      [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 4], [2, 4]],
      [[1, 0], [1, 1], [1, 2], [1, 3], [2, 3], [3, 3], [3, 4], [4, 4]],
      [[2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3]],
      [[2, 1], [2, 2], [3, 2], [3, 1]],
    ],
  },
  // 5x5 - 5 pairs A
  {
    size: 5,
    paths: [
      [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]],
      [[0, 2], [0, 3], [0, 4], [1, 4], [1, 3], [1, 2]],
      [[3, 0], [4, 0], [4, 1], [3, 1]],
      [[2, 2], [3, 2], [4, 2], [4, 3], [3, 3]],
      [[2, 3], [2, 4], [3, 4], [4, 4]],
    ],
  },
  // 5x5 - 5 pairs B
  {
    size: 5,
    paths: [
      [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3]],
      [[1, 0], [1, 1], [1, 2], [2, 2], [2, 1]],
      [[0, 4], [1, 4], [2, 4], [2, 3], [3, 3]],
      [[2, 0], [3, 0], [4, 0], [4, 1], [3, 1], [3, 2]],
      [[4, 2], [4, 3], [4, 4], [3, 4]],
    ],
  },
  // 6x6 - 5 pairs
  {
    size: 6,
    paths: [
      [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 5], [2, 5]],
      [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [2, 4], [3, 4]],
      [[2, 0], [3, 0], [4, 0], [5, 0], [5, 1], [5, 2], [5, 3]],
      [[2, 1], [2, 2], [2, 3], [3, 3], [4, 3], [4, 2], [4, 1], [3, 1], [3, 2]],
      [[3, 5], [4, 5], [5, 5], [5, 4], [4, 4]],
    ],
  },
  // 6x6 - 6 pairs
  {
    size: 6,
    paths: [
      [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1]],
      [[0, 2], [0, 3], [1, 3], [1, 2], [2, 2], [3, 2]],
      [[0, 4], [0, 5], [1, 5], [1, 4], [2, 4], [2, 3]],
      [[3, 0], [4, 0], [5, 0], [5, 1], [4, 1], [3, 1]],
      [[3, 3], [4, 3], [4, 2], [5, 2], [5, 3], [5, 4]],
      [[2, 5], [3, 5], [3, 4], [4, 4], [4, 5], [5, 5]],
    ],
  },
  // 7x7 - 6 pairs
  {
    size: 7,
    paths: [
      [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [1, 6], [2, 6]],
      [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 5], [3, 5]],
      [[2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [6, 1], [6, 2], [6, 3]],
      [[2, 1], [2, 2], [2, 3], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [3, 1], [3, 2], [3, 3]],
      [[5, 1], [5, 2], [5, 3], [5, 4], [5, 5], [4, 5]],
      [[3, 6], [4, 6], [5, 6], [6, 6], [6, 5], [6, 4]],
    ],
  },
];

function transformCoord(
  r: number,
  c: number,
  size: number,
  rot: number,
  flip: boolean,
): CellCoord {
  let nr = r;
  let nc = flip ? size - 1 - c : c;
  for (let i = 0; i < rot; i++) {
    const tmp = nr;
    nr = nc;
    nc = size - 1 - tmp;
  }
  return { r: nr, c: nc };
}

export function getFlowLevel(levelNumber: number): FlowLevel {
  const idx = Math.max(0, levelNumber - 1);
  // Progress smoothly from 5x5 -> 6x6 -> 7x7
  let templateIndex: number;
  if (idx < 6) {
    templateIndex = idx % 3;
  } else if (idx < 16) {
    templateIndex = 3 + (idx % 2);
  } else {
    templateIndex = idx % BASE_TEMPLATES.length;
  }

  const template = BASE_TEMPLATES[templateIndex];
  const rot = (idx * 3 + Math.floor(idx / 3)) % 4;
  const flip = idx % 2 === 1;
  const colorShift = idx % FLOW_COLORS.length;

  const pairs: FlowPair[] = template.paths.map((rawPath, pIdx) => {
    const solution = rawPath.map(([r, c]) => transformCoord(r, c, template.size, rot, flip));
    const colorIndex = pIdx;
    return {
      colorIndex,
      color: FLOW_COLORS[(pIdx + colorShift) % FLOW_COLORS.length],
      start: solution[0],
      end: solution[solution.length - 1],
      solution,
    };
  });

  return {
    levelNumber,
    size: template.size,
    pairs,
  };
}
