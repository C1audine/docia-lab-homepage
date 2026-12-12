// 研究插图沿用原有采样点与连线，预计算曲线可减少同一插图在多个页面反复取样。
const networkPoints = [[16,81],[61,40],[91,92],[130,27],[153,67],[190,104],[221,35],[255,69],[301,21],[314,96]];
const networkEdges = [[0,1],[0,2],[1,2],[1,3],[1,4],[2,4],[2,5],[3,4],[3,6],[4,5],[4,6],[4,7],[5,7],[5,9],[6,7],[6,8],[7,8],[7,9],[8,9]];
const agentsPaths = Array.from({ length: 7 }, (_, row) =>
  Array.from({ length: 86 }, (_, i) => {
    const x = 4 * i;
    const y = 58 + (row - 3) * 14 * Math.exp(-x / 110) + 20 * Math.sin(x / 55 + row * .38) * Math.exp(-x / 225);
    return `${x},${y}`;
  }).join(' ')
);
const contourPaths = Array.from({ length: 17 }, (_, row) => {
  const radius = row + 2;
  return Array.from({ length: 141 }, (_, i) => {
    const angle = i * Math.PI * 2 / 140;
    const x = 160 + Math.cos(angle) * radius * (8.7 + 1.5 * Math.sin(3 * angle));
    const y = 60 + Math.sin(angle) * radius * (4.7 + 1.1 * Math.cos(2 * angle));
    return `${x},${y}`;
  }).join(' ');
});

export function ResearchArt({ type }: { type: string }) {
  let shapes;
  if (type === 'network') {
    shapes = <>
      {networkEdges.map(([a, b]) => <path key={`${a}-${b}`} d={`M${networkPoints[a]} L${networkPoints[b]}`} />)}
      {networkPoints.map(([x, y]) => <circle key={x} cx={x} cy={y} r="4" fill="#b7deca" />)}
    </>;
  } else {
    const paths = type === 'agents' ? agentsPaths : contourPaths;
    shapes = paths.map((points, i) => <polyline key={i} points={points} />);
  }
  return (
    <svg className={`research-art art-${type}`} viewBox="0 0 335 118"
      preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.15">{shapes}</g>
    </svg>
  );
}
