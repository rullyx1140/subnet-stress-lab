'use strict';
/* Subnet Stress Lab core — deterministic, offline, no network. UMD for browser + Node. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.StressLab = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  const num = (v, d=0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
  function normalize(xs){ const s=xs.reduce((a,b)=>a+Math.max(0,b),0); return s>0?xs.map(x=>Math.max(0,x)/s):xs.map(()=>xs.length?1/xs.length:0); }
  function gini(xs){ const a=[...xs].filter(x=>x>=0).sort((x,y)=>x-y); const n=a.length, s=a.reduce((x,y)=>x+y,0); if(!n||!s) return 0; let cum=0; a.forEach((x,i)=>cum+=(i+1)*x); return clamp((2*cum)/(n*s)-(n+1)/n,0,1); }
  function hhi(xs){ return normalize(xs).reduce((a,x)=>a+x*x,0); }
  function cosine(a,b){ let d=0,na=0,nb=0; const n=Math.min(a.length,b.length); for(let i=0;i<n;i++){d+=a[i]*b[i];na+=a[i]*a[i];nb+=b[i]*b[i];} return na&&nb?d/Math.sqrt(na*nb):0; }
  function parseCSV(text){
    const lines=text.trim().split(/\r?\n/).filter(Boolean); if(lines.length<2) throw new Error('CSV needs a header and at least one row');
    const head=lines[0].split(',').map(s=>s.trim());
    return lines.slice(1).map(line=>{ const cells=line.split(',').map(s=>s.trim()); const o={}; head.forEach((h,i)=>o[h]=cells[i]); return o; });
  }
  function parseSnapshot(input){
    let data = typeof input==='string' ? (input.trim().startsWith('{')||input.trim().startsWith('[') ? JSON.parse(input) : parseCSV(input)) : input;
    const rows = Array.isArray(data) ? data : (data.neurons || data.miners || data.rows || []);
    if(!Array.isArray(rows)||!rows.length) throw new Error('No neuron rows found (expected array, or {neurons:[...]})');
    const neurons = rows.map((r,i)=>({
      uid: r.uid!==undefined?num(r.uid,i):i,
      hotkey: String(r.hotkey||r.address||('neuron-'+i)),
      stake: Math.max(0,num(r.stake)), incentive: Math.max(0,num(r.incentive)),
      emission: Math.max(0,num(r.emission)), trust: clamp(num(r.trust),0,1),
      consensus: clamp(num(r.consensus),0,1), active: r.active===undefined?true:!!(r.active===true||r.active==='true'||r.active===1||r.active==='1'),
      validator: !!(r.validator===true||r.validator==='true'||r.validator===1||r.validator==='1'||num(r.validatorTrust)>0),
      weights: Array.isArray(r.weights)?r.weights.map(x=>Math.max(0,num(x))):[]
    }));
    return { netuid: data && data.netuid!==undefined?num(data.netuid):null, neurons };
  }
  function analyze(snapshot){
    const ns=snapshot.neurons, miners=ns.filter(n=>!n.validator), vals=ns.filter(n=>n.validator&&n.weights.length);
    const stakeHHI=hhi(ns.map(n=>n.stake)), incHHI=hhi(miners.map(n=>n.incentive)), emHHI=hhi(miners.map(n=>n.emission));
    const sortedInc=[...miners].sort((a,b)=>b.incentive-a.incentive);
    const top10Share=normalize(sortedInc.map(n=>n.incentive)).slice(0,10).reduce((a,b)=>a+b,0);
    const inactive=miners.filter(n=>!n.active||n.incentive===0).length;
    const copyPairs=[];
    for(let i=0;i<vals.length;i++)for(let j=i+1;j<vals.length;j++){ const c=cosine(vals[i].weights,vals[j].weights); if(c>=0.999) copyPairs.push({a:vals[i].uid,b:vals[j].uid,cosine:+c.toFixed(4)}); }
    // validator disagreement: mean per-miner std of normalized weights
    let disagreement=0;
    if(vals.length>1){ const norm=vals.map(v=>normalize(v.weights)); const m=Math.max(...norm.map(w=>w.length)); let tot=0,cnt=0;
      for(let k=0;k<m;k++){ const col=norm.map(w=>w[k]||0); const mean=col.reduce((a,b)=>a+b,0)/col.length; tot+=Math.sqrt(col.reduce((a,b)=>a+(b-mean)**2,0)/col.length); cnt++; }
      disagreement=cnt?tot/cnt:0; }
    const findings=[];
    if(stakeHHI>0.25) findings.push({level:'high',text:'Stake is highly concentrated (HHI '+stakeHHI.toFixed(3)+') — few holders can dominate validator selection.'});
    else if(stakeHHI>0.15) findings.push({level:'medium',text:'Stake concentration is elevated (HHI '+stakeHHI.toFixed(3)+').'});
    if(top10Share>0.6) findings.push({level:'high',text:'Top 10 miners take '+(top10Share*100).toFixed(1)+'% of incentive.'});
    if(copyPairs.length) findings.push({level:'high',text:copyPairs.length+' validator pair(s) with weight cosine ≥0.999 — possible weight-copying.'});
    if(miners.length&&inactive/miners.length>0.3) findings.push({level:'medium',text:inactive+' of '+miners.length+' miners inactive or zero-incentive.'});
    if(disagreement>0.05) findings.push({level:'medium',text:'Validators disagree strongly on miner weights (mean σ '+disagreement.toFixed(4)+').'});
    if(!findings.length) findings.push({level:'ok',text:'No concentration, copying, or inactivity red flags at current thresholds.'});
    let health=100;
    health-=clamp((stakeHHI-0.1)*120,0,30); health-=clamp((top10Share-0.4)*60,0,25);
    health-=Math.min(25,copyPairs.length*8); health-=miners.length?clamp((inactive/miners.length-0.15)*40,0,15):0;
    health-=clamp((disagreement-0.02)*300,0,15);
    return { netuid:snapshot.netuid, neurons:ns.length, miners:miners.length, validators:vals.length,
      stakeHHI:+stakeHHI.toFixed(4), incentiveHHI:+incHHI.toFixed(4), emissionHHI:+emHHI.toFixed(4),
      incentiveGini:+gini(miners.map(n=>n.incentive)).toFixed(4), top10Share:+top10Share.toFixed(4),
      inactive, copyPairs, disagreement:+disagreement.toFixed(5), health:Math.round(clamp(health,0,100)), findings,
      topMiners:sortedInc.slice(0,10).map(n=>({uid:n.uid,hotkey:n.hotkey,incentive:n.incentive,emission:n.emission,trust:n.trust})) };
  }
  function simulateRewards(scores, mechanism='proportional', opts={}){
    const s=scores.map(x=>Math.max(0,num(x)));
    if(mechanism==='softmax'){ const t=opts.temperature||0.1, m=Math.max(...s,0); return normalize(s.map(x=>Math.exp((x-m)/t))); }
    if(mechanism==='clipped'){ const cap=opts.cap||0.1; let r=normalize(s); for(let it=0;it<50;it++){ const over=r.reduce((a,x)=>a+Math.max(0,x-cap),0); if(over<1e-12)break; const under=r.filter(x=>x<cap).length||1; r=r.map(x=>x>cap?cap:x+over/under*(x<cap?1:0)); } return normalize(r); }
    if(mechanism==='rank'){ const order=s.map((x,i)=>[x,i]).sort((a,b)=>b[0]-a[0]); const out=new Array(s.length).fill(0); order.forEach(([x],rank)=>{ out[order[rank][1]]=x>0?1/(rank+1):0; }); return normalize(out); }
    return normalize(s); // proportional
  }
  function gamingTests(scores){
    const base=simulateRewards(scores,'proportional');
    const top=scores.indexOf(Math.max(...scores));
    // Sybil: split top miner into 5 identities with same total score
    const sybilScores=[...scores]; const each=scores[top]/5; sybilScores.splice(top,1,each,each,each,each,each);
    const sybil=simulateRewards(sybilScores,'proportional').slice(top,top+5).reduce((a,b)=>a+b,0);
    const sybilClipped=simulateRewards(sybilScores,'clipped',{cap:0.1}).slice(top,top+5).reduce((a,b)=>a+b,0);
    const baseClipped=simulateRewards(scores,'clipped',{cap:0.1})[top];
    // Collusion: bottom half inflate each other x3
    const coll=[...scores]; const idx=scores.map((x,i)=>[x,i]).sort((a,b)=>a[0]-b[0]).slice(0,Math.floor(scores.length/2)).map(x=>x[1]);
    idx.forEach(i=>coll[i]*=3);
    const collShare=simulateRewards(coll,'proportional').filter((_,i)=>idx.includes(i)).reduce((a,b)=>a+b,0);
    const baseShare=base.filter((_,i)=>idx.includes(i)).reduce((a,b)=>a+b,0);
    return { topMinerIndex:top, topShare:+base[top].toFixed(4),
      sybil:{ proportionalShare:+sybil.toFixed(4), clippedShare:+sybilClipped.toFixed(4), clippedBase:+baseClipped.toFixed(4),
        note:'Splitting one miner into 5 identities keeps proportional share but multiplies a per-identity cap — caps need identity cost.' },
      collusion:{ baseShare:+baseShare.toFixed(4), inflatedShare:+collShare.toFixed(4),
        note:'Bottom-half mutual inflation ×3 under proportional rewards; compare clipped/softmax in the simulator.' } };
  }
  function sampleSnapshot(seed=42){
    let s=seed; const rnd=()=>{ s=(s*1103515245+12345)%2147483648; return s/2147483648; };
    const neurons=[]; const N=64;
    const quality=Array.from({length:N},(_,i)=>Math.pow(rnd(),1.6)*(i<8?1.8:1));
    for(let i=0;i<N;i++){ const isVal=i<12;
      neurons.push({uid:i,hotkey:'5F'+String(1000+i),stake:isVal?Math.round(20000*Math.pow(rnd(),2)+500):Math.round(rnd()*800),
        incentive:isVal?0:+quality[i].toFixed(4),emission:isVal?0:+(quality[i]*12).toFixed(3),
        trust:+clamp(quality[i],0,1).toFixed(3),consensus:+clamp(quality[i]*0.9,0,1).toFixed(3),
        active:rnd()>0.12,validator:isVal,
        weights:isVal?quality.map(q=>+(q*(0.55+rnd()*0.9)).toFixed(4)):[]});
    }
    // plant a weight-copying pair so the detector has something honest to find in the fixture
    neurons[3].weights=[...neurons[1].weights];
    return {netuid:0,neurons};
  }
  function reportMarkdown(a,g){
    return ['# Subnet Stress Lab report','',`NetUID: ${a.netuid??'unknown'} · Neurons: ${a.neurons} · Miners: ${a.miners} · Validators with weights: ${a.validators}`,
    `Health score: **${a.health}/100**`,'','## Concentration',
    `- Stake HHI: ${a.stakeHHI}`,`- Incentive HHI: ${a.incentiveHHI} · Gini: ${a.incentiveGini}`,
    `- Top-10 incentive share: ${(a.top10Share*100).toFixed(1)}%`,`- Inactive/zero miners: ${a.inactive}`,
    `- Weight-copy pairs (cosine ≥0.999): ${a.copyPairs.length}`,`- Validator disagreement σ: ${a.disagreement}`,'','## Findings',
    ...a.findings.map(f=>`- [${f.level}] ${f.text}`),'','## Gaming tests',
    `- Sybil split (proportional): ${(g.sybil.proportionalShare*100).toFixed(1)}% · (clipped cap 10%): ${(g.sybil.clippedShare*100).toFixed(1)}% vs ${(g.sybil.clippedBase*100).toFixed(1)}% unsplit`,
    `- Collusion inflation: ${(g.collusion.baseShare*100).toFixed(1)}% → ${(g.collusion.inflatedShare*100).toFixed(1)}%`,'',
    '_Generated offline by Subnet Stress Lab. Sample data is a labelled fixture, not live chain data._'].join('\n');
  }
  return { parseSnapshot, parseCSV, analyze, simulateRewards, gamingTests, sampleSnapshot, reportMarkdown, _internals:{gini,hhi,cosine,normalize} };
});
