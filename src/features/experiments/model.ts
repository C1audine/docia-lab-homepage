// 三种拓扑共用八个节点。布局坐标仅用于绘图，数值迭代只使用拓扑的边。
export const layouts = {
  Mesh: [[51,125],[132,55],[151,166],[235,109],[290,46],[336,154],[416,87],[429,184]],
  Ring: [[78,117],[126,56],[239,37],[352,56],[404,117],[352,179],[239,199],[126,179]],
  Star: [[240,118],[59,120],[126,55],[247,36],[354,59],[419,137],[328,191],[159,192]]
};
export type Topology = keyof typeof layouts;
type Edge = [number, number];

const edgeLists: Record<Topology, Edge[]> = {
  Mesh: [[0,1],[0,2],[1,2],[1,3],[1,4],[2,3],[2,5],[3,4],[3,5],[3,6],[4,6],[5,6],[5,7],[6,7]],
  Ring: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0]],
  Star: [[0,1],[0,2],[0,3],[0,4],[0,5],[0,6],[0,7]]
};
export function isTopology(value: unknown): value is Topology {
  return typeof value === 'string' && Object.hasOwn(layouts, value);
}

export function edgesFor(name: Topology): Edge[];
export function edgesFor(name: string): Edge[] | undefined;
export function edgesFor(name: string) {
  return isTopology(name) ? edgeLists[name] : undefined;
}

export const mean = (values: number[]) => values.reduce((a,b)=>a+b,0)/values.length;
export function rms(values: number[]) {
  const avg=mean(values);
  return Math.sqrt(mean(values.map(v=>(v-avg)**2)));
}
export function simulate(initial: number[], topology: Topology, tolerance: number) {
  const links = edgesFor(topology);
  const degree = initial.map(()=>0);
  for (const [a,b] of links) { degree[a]++; degree[b]++; }
  // 每条边使用对称且由两端最大度数决定的权重。流量在一端减去、在另一端加回，总负载保持不变。
  const weights = links.map(([a,b])=>[a,b, .85/(1+Math.max(degree[a],degree[b]))] as const);
  const states = [initial.slice()], errors = [rms(initial)];
  // 以节点负载的均方根偏差衡量收敛，最多保存初始状态和 1000 轮迭代。
  while (errors[errors.length-1]>tolerance && states.length<1001) {
    // 每一轮都从上一轮的同一快照读取，避免边的遍历顺序改变结果。
    const prev=states[states.length-1], next=prev.slice();
    for (const [a,b,weight] of weights) {
      const flow=weight*(prev[a]-prev[b]);
      next[a]-=flow; next[b]+=flow;
    }
    states.push(next); errors.push(rms(next));
  }
  return {states,errors};
}
