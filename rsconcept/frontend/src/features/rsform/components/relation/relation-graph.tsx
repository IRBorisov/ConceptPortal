import { useTx } from '@/i18n';

import { type Choice, type Question } from './answers';

function example({ property }: Question, positive: boolean, one: boolean) {
  switch (property) {
    case 'one':
      return positive
        ? [[0], [1]]
        : [
            [0, 1],
            [1, 2]
          ];
    case 'full':
      return positive ? [[0], [1]] : [[0], []];
    case 'apart':
      return one
        ? [[0], [positive ? 1 : 0]]
        : positive
          ? [
              [0, 1],
              [2, 3]
            ]
          : [
              [0, 1],
              [1, 2]
            ];
    case 'equal':
      return one ? [[0], [positive ? 0 : 1]] : [[0, 1], positive ? [0, 1] : [2, 3]];
    case 'subset':
      return positive
        ? [
            [0, 1],
            [0, 1, 2]
          ]
        : one
          ? [[0], [1]]
          : [
              [0, 1],
              [1, 2]
            ];
    case 'overlap':
      return positive
        ? [
            [0, 1],
            [1, 2]
          ]
        : one
          ? [[0], [1]]
          : [
              [0, 1],
              [2, 3]
            ];
  }
}
export function RelationGraph({ question, choice, one }: { question: Question; choice?: Choice; one: boolean }) {
  const tx = useTx();
  if (!choice) {
    return (
      <svg viewBox='0 0 116 45' aria-hidden className='h-11 w-28 text-muted-foreground'>
        <g fill='none' stroke='currentColor' strokeWidth='1.5'>
          <path d='M26 11 47 20 M26 33 47 24 M87 11 66 20 M87 33 66 24' strokeDasharray='3 3' />
          <circle cx='23' cy='11' r='3' />
          <circle cx='23' cy='33' r='3' />
          <circle cx='90' cy='11' r='3' />
          <circle cx='90' cy='33' r='3' />
        </g>
        <text x='56.5' y='28' textAnchor='middle' fill='currentColor' fontSize='17'>
          ?
        </text>
      </svg>
    );
  }
  const free = choice === 'free';
  const groups = free
    ? [
        [0, 1, 2],
        [0, 1, 2],
        [0, 1, 2]
      ]
    : example(question, choice === 'require', one);
  const other = Math.max(2, 1 + Math.max(...groups.flat()));
  const inverse = question.side === 1;
  const sizeX = inverse ? other : groups.length;
  const sizeY = inverse ? groups.length : other;
  const edges = groups.flatMap((group, i) => group.map(j => (inverse ? { x: j, y: i } : { x: i, y: j })));
  const pos = (i: number, n: number) => 22 + (i - (n - 1) / 2) * Math.min(21, 33 / (n - 1));
  const label = edges.map(({ x, y }) => '(x' + (x + 1) + ', y' + (y + 1) + ')').join(', ');
  const color = (i: number) => (free ? 'text-primary' : i ? 'text-primary' : 'text-constructive');
  function nodes(left: boolean) {
    const count = left ? sizeX : sizeY;
    return Array.from({ length: count }, (_, i) => (
      <g key={i} className={left !== inverse ? color(i) : undefined} fill='currentColor'>
        <circle cx={left ? 23 : 90} cy={pos(i, count)} r='3' />
        <text x={left ? 4 : 96} y={pos(i, count) + 4}>
          {left ? 'x' : 'y'}
          {i + 1}
        </text>
      </g>
    ));
  }
  return (
    <svg
      viewBox='0 0 116 45'
      role='img'
      aria-label={(free ? tx('tx.link.free') : tx('tx.link.valid')) + ' · ' + label}
      className='h-11 w-28 text-[11px]'
    >
      <title>{label}</title>
      {edges.map(({ x, y }) => (
        <line
          key={x + '-' + y}
          x1='23'
          x2='90'
          y1={pos(x, sizeX)}
          y2={pos(y, sizeY)}
          className={color(inverse ? y : x)}
          stroke='currentColor'
          strokeWidth={free ? 1 : 1.5}
        />
      ))}
      {nodes(true)}
      {nodes(false)}
    </svg>
  );
}
