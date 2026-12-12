import {icon} from '../../ui.ts';
import {S,fill} from '../../i18n.ts';
import {layouts,edgesFor,isTopology,mean,simulate,type Topology} from './model.ts';
const names=Object.keys(layouts);
const nodeName=(i: number)=>'N'+String(i+1).padStart(2,'0');
// 站点快照包含通用实验设置，不强制每个快照都有网络演示参数。挂载此演示前校验所需字段。
function readOptions(data: Record<string, unknown>) {
  const { topology, initialLoads, capacity, tolerance, previewRound } = data;
  if (!isTopology(topology) || !Array.isArray(initialLoads) || initialLoads.length !== layouts[topology].length ||
      !initialLoads.every((value): value is number => typeof value === 'number' && Number.isFinite(value)) ||
      typeof capacity !== 'number' || typeof tolerance !== 'number' || typeof previewRound !== 'number') {
    throw new Error('Network experiment configuration is incomplete.');
  }
  return { topology, initialLoads, capacity, tolerance, previewRound };
}

// 负载均衡演示位于多智能体控制详情页，使用与另外两个演示相同的版式。
export function experiment(settings: Record<string, unknown>){
  const options=readOptions(settings), L=S().experiment;
  return `<section class="research-demo" id="simulation" aria-labelledby="simulation-title">
   <div class="demo-head">
    <div>
     <p class="demo-kicker">${S().researchDemo.kicker}</p>
     <h2 id="simulation-title">${L.title}</h2>
     <p class="demo-intro">${L.intro}</p>
    </div>
    <div class="sim-actions"><button id="run" class="btn primary"></button><button id="reset" class="square-btn" aria-label="${L.restart}" title="${L.restart}">${icon('reset')}</button></div>
   </div>
   <div class="demo-panel">
    <div class="demo-toolbar">
     <div class="demo-field"><label for="topology">${L.topologyLabel}</label><select id="topology">${names.map(n=>`<option>${n}</option>`).join('')}</select></div>
     <div class="demo-field"><label for="node-pick">${L.selectedServer}</label><select id="node-pick">${options.initialLoads.map((_,i)=>`<option value="${i}">${nodeName(i)}</option>`).join('')}</select></div>
     <div class="demo-field demo-field-wide"><label for="load">${L.initialLoad}</label><div class="demo-range"><input id="load" type="range" aria-label="${L.loadLabel}" min="0" max="${Math.round(options.capacity*1.5)}" step="1"><output id="load-val" for="load"></output></div></div>
     <span class="round" id="round"></span>
    </div>
    <div class="demo-visual demo-split">
     <div class="demo-pane">
      <div class="demo-pane-head"><h3>${icon('network',18)}${L.networkTitle}</h3></div>
      <div class="net-board"><svg class="network-svg" id="network" viewBox="0 0 480 235" role="group" aria-label="${L.networkAria}"></svg><div class="board-foot"><span><i class="dot-key"></i>${L.edgeServer}</span><span><i class="line-key"></i>${L.link}</span></div></div>
     </div>
     <div class="demo-pane">
      <div class="demo-pane-head"><h3>${icon('chart',18)}${L.convergence}</h3></div>
      <div class="chart-wrap"><p class="demo-chart-title">${L.chartTitle} <span>${L.chartUnit}</span></p><svg viewBox="0 0 430 173" id="curve" role="img" aria-label="${L.chartAria}"></svg><div class="curve-legend" id="curve-legend"></div></div>
     </div>
    </div>
    <div class="demo-stats" aria-live="polite"><div><span>${L.efficiency}</span><strong id="efficiency"></strong></div><div><span>${L.withinCapacity}</span><strong id="capacity"></strong></div><div><span>${L.roundsToBalance}</span><strong id="balanced"></strong></div></div>
   </div>
   <details class="method"><summary>${L.howTitle}</summary><div><p>${fill(L.howP1,{capacity:options.capacity})}</p><p>${fill(L.howP2,{i:'<i>i</i>',j:'<i>j</i>',d:'<i>d</i>'})}</p><p>${fill(L.howP3,{tolerance:options.tolerance,capacity:options.capacity})}</p></div></details>
  </section>`;
}
export function mountExperiment(root: HTMLElement, settings: Record<string, unknown>){
  const options=readOptions(settings), L=S().experiment;
  const need = <T extends Element = HTMLElement>(id: string): T => {
    const element = root.querySelector<T>('#' + id);
    if (!element) throw new Error('Network demo markup is missing #' + id);
    return element;
  };
  const topologySelect = need<HTMLSelectElement>('topology');
  const nodeSelect = need<HTMLSelectElement>('node-pick');
  const loadInput = need<HTMLInputElement>('load');
  const runButton = need<HTMLButtonElement>('run');
  const resetButton = need<HTMLButtonElement>('reset');
  const network = need<SVGSVGElement>('network');
  const curve = need<SVGSVGElement>('curve');
  const curveLegend = need('curve-legend');
  const loadOutput = need('load-val');
  const roundOutput = need('round');
  const efficiency = need('efficiency');
  const capacity = need('capacity');
  const balanced = need('balanced');
  const listeners = new AbortController();
  const initial=options.initialLoads.slice();
  let topology=options.topology, selected=0, k=options.previewRound;
  let timer: ReturnType<typeof setInterval> | null = null;
  let run: ReturnType<typeof simulate>, ref: ReturnType<typeof simulate>, refName: Topology;
  // 用相同初始负载计算对照拓扑，图表中的两条曲线才可直接比较。
  function compute(){run=simulate(initial,topology,options.tolerance);refName=topology==='Ring'?'Mesh':'Ring';ref=simulate(initial,refName,options.tolerance);k=Math.min(k,run.states.length-1);}
  function stop(){if(timer)clearInterval(timer);timer=null;}
  function makeNetwork(){
    const coords=layouts[topology], states=run.states[k], cap=options.capacity;
    const edges=edgesFor(topology).map(([a,b])=>`<line x1="${coords[a][0]}" y1="${coords[a][1]}" x2="${coords[b][0]}" y2="${coords[b][1]}" stroke="${a===selected||b===selected?'#67a98f':'#99bdb0'}" stroke-width="1.6"/>`).join('');
    const nodes=coords.map(([x,y],i)=>{
      const radius=6+5*Math.min(1.5,states[i]/cap);
      const color=i===selected?'#128365':states[i] > cap?'#174b59':i%3===1?'var(--sky)':'#278c75';
      return `<g class="server" role="button" tabindex="0" aria-pressed="${i===selected}" aria-label="${nodeName(i)} · ${states[i].toFixed(1)}" data-node="${i}" transform="translate(${x} ${y})"><title>${nodeName(i)} · ${states[i].toFixed(1)}</title><circle r="21" fill="transparent"/><circle class="halo" r="${radius+5}" fill="${i===selected?'#d3eddf':'#e1eee8'}" stroke="${i===selected?'#7bbda3':'#c4dad0'}"/><circle r="${radius}" fill="${color}" stroke="white" stroke-width="1.5"/><circle r="2.5" fill="#eaffef"/><text class="node-tag" text-anchor="middle" y="${radius+22}">${nodeName(i)} · ${states[i].toFixed(1)}</text></g>`;
    }).join('');
    // 重绘会替换 SVG 节点，把焦点按节点编号归还，保留键盘操作位置。
    const focused=document.activeElement?.getAttribute('data-node');
    network.innerHTML=edges+nodes;
    if(focused!=null)network.querySelector<SVGElement>('[data-node="'+focused+'"]')?.focus({preventScroll:true});
  }
  function chart(){
    const x0=34,y0=12,w=379,h=118;
    const horizon=Math.max(12,Math.ceil(Math.max(run.errors.length-1,ref.errors.length-1)/4)*4);
    const ymax=Math.max(1,Math.ceil(run.errors[0]/3)*3);
    const xx=(i: number)=>x0+w*i/horizon, yy=(e: number)=>y0+h-h*e/ymax;
    const pts=(values: number[])=>values.map((e,i)=>`${xx(i).toFixed(2)},${yy(e).toFixed(2)}`).join(' ');
    let grid='';
    for(let i=0;i<=3;i++){const y=y0+h*i/3;grid+=`<line class="gridline" x1="${x0}" y1="${y}" x2="${x0+w}" y2="${y}"/><text x="${x0-8}" y="${y+4}" text-anchor="end">${Math.round(ymax*(3-i)/3)}</text>`;}
    for(let i=0;i<=4;i++){grid+=`<text x="${xx(horizon*i/4)}" y="${y0+h+18}" text-anchor="middle">${horizon*i/4}</text>`;}
    const data=run.errors.slice(0,k+1);
    curve.innerHTML=`<defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#70c4a5" stop-opacity=".36"/><stop offset="1" stop-color="#70c4a5" stop-opacity=".03"/></linearGradient></defs>${grid}<polygon points="${x0},${y0+h} ${pts(data)} ${xx(k)},${y0+h}" fill="url(#chart-fill)"/><polyline points="${pts(ref.errors)}" fill="none" stroke="#63aaba" stroke-width="2" stroke-dasharray="5 4"/><polyline points="${pts(data)}" fill="none" stroke="#198566" stroke-width="2.8" stroke-linejoin="round"/><circle cx="${xx(k)}" cy="${yy(data[data.length-1])}" r="4.1" fill="#198566" stroke="white" stroke-width="1.7"/><text x="218" y="170" text-anchor="middle">${L.communicationRound}</text>`;
    curveLegend.innerHTML=`<span><i class="line-key strong"></i>${topology}</span><span><i class="line-key dashed"></i>${refName} ${L.reference}</span>`;
  }
  function paint(){
    const v=run.states[k], peak=Math.max(...v), finished=k===run.states.length-1;
    topologySelect.value=topology;nodeSelect.value=String(selected);
    loadInput.value=String(initial[selected]);loadOutput.textContent=initial[selected]+' u';
    runButton.innerHTML=icon(timer?'pause':'play',15)+(timer?L.pause:finished?L.replay:L.run);
    roundOutput.textContent=fill(L.round,{n:String(k).padStart(2,'0')});
    efficiency.textContent=(peak?100*mean(v)/peak:100).toFixed(1)+'%';
    capacity.textContent=v.filter(x=>x<=options.capacity+1e-9).length+' / '+v.length;
    balanced.textContent=(run.states.length-1)+' '+L.rounds;
    makeNetwork();chart();
  }
  function pick(i: number){selected=i;paint();}
  function selectedNode(event: Event) {
    const target = event.target;
    return target instanceof Element ? target.closest<SVGElement>('[data-node]')?.dataset.node : undefined;
  }
  network.addEventListener('click',event=>{
    const node = selectedNode(event);
    if (node != null) pick(Number(node));
  }, {signal: listeners.signal});
  network.addEventListener('keydown',event=>{
    const node = selectedNode(event);
    if (node != null && ['Enter',' '].includes(event.key)) {event.preventDefault();pick(Number(node));}
  }, {signal: listeners.signal});
  nodeSelect.onchange=()=>pick(Number(nodeSelect.value));
  loadInput.oninput=()=>{stop();initial[selected]=Number(loadInput.value);k=0;compute();paint();};
  topologySelect.onchange=()=>{
    if (!isTopology(topologySelect.value)) return;
    stop();topology=topologySelect.value;k=0;compute();paint();
  };
  resetButton.onclick=()=>{stop();k=0;paint();};
  runButton.onclick=()=>{
    if(timer) stop();
    else {
      if(k===run.states.length-1)k=0;
      if(run.states.length>1)timer=setInterval(()=>{k++;if(k>=run.states.length-1)stop();paint();},350);
    }
    paint();
  };
  compute();paint();
  // React 卸载演示时同时停止动画和容器监听，避免切页后继续刷新已移除的 DOM。
  return () => {stop();listeners.abort();};
}
