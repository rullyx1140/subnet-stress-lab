'use strict';
const $=id=>document.getElementById(id); let snapshot=null,analysis=null,gaming=null;
$('sample').onclick=()=>{ snapshot=StressLab.sampleSnapshot(); $('input').value=JSON.stringify(snapshot); run(); };
$('file').onchange=e=>{ const f=e.target.files[0]; if(!f)return; f.text().then(t=>{$('input').value=t; run();}); };
$('run').onclick=run;
function run(){ $('err').textContent='';
  try{ snapshot=StressLab.parseSnapshot($('input').value); }catch(e){ $('err').textContent=e.message; return; }
  analysis=StressLab.analyze(snapshot);
  const scores=snapshot.neurons.filter(n=>!n.validator).map(n=>n.incentive);
  gaming=StressLab.gamingTests(scores);
  $('results').hidden=$('sim').hidden=false;
  const m=[['Health',analysis.health+'/100'],['Neurons',analysis.neurons],['Miners',analysis.miners],['Stake HHI',analysis.stakeHHI],
    ['Top-10 share',(analysis.top10Share*100).toFixed(1)+'%'],['Copy pairs',analysis.copyPairs.length],['Inactive',analysis.inactive],['Disagreement σ',analysis.disagreement]];
  $('metrics').innerHTML=m.map(([k,v])=>`<div class="metric"><b>${v}</b>${k}</div>`).join('');
  $('findings').innerHTML=analysis.findings.map(f=>`<li class="${f.level}">[${f.level}] ${f.text}</li>`).join('');
  document.querySelector('#top tbody').innerHTML=analysis.topMiners.map(n=>`<tr><td>${n.uid}</td><td>${n.hotkey}</td><td>${n.incentive}</td><td>${n.emission}</td><td>${n.trust}</td></tr>`).join('');
  draw(scores); simulate();
}
function draw(scores){ const c=$('chart'),x=c.getContext('2d'); x.clearRect(0,0,c.width,c.height);
  const top=[...scores].sort((a,b)=>b-a).slice(0,32), max=Math.max(...top,0.001), w=c.width/top.length;
  top.forEach((v,i)=>{ const h=(v/max)*(c.height-30); x.fillStyle=i<10?'#22c55e':'#2f6f4f'; x.fillRect(i*w+2,c.height-h,w-4,h); });
  x.fillStyle='#8b98a5'; x.fillText('Miner incentive distribution (top 32)',10,16); }
$('simulate').onclick=simulate;
function simulate(){ if(!snapshot)return; const miners=snapshot.neurons.filter(n=>!n.validator);
  const scores=miners.map(n=>n.incentive), mech=$('mech').value;
  const r=StressLab.simulateRewards(scores,mech,{temperature:0.1,cap:0.1});
  const rows=miners.map((n,i)=>[n.uid,r[i]]).sort((a,b)=>b[1]-a[1]).slice(0,10);
  $('simout').innerHTML=`<h3>${mech} — top 10 reward share</h3>`+rows.map(([uid,s])=>`<div>UID ${uid}: ${(s*100).toFixed(2)}%</div>`).join('');
  $('gaming').innerHTML=`<h3>Gaming tests</h3><p>Sybil split ×5: proportional ${(gaming.sybil.proportionalShare*100).toFixed(1)}% · clipped ${(gaming.sybil.clippedShare*100).toFixed(1)}% (unsplit ${(gaming.sybil.clippedBase*100).toFixed(1)}%). ${gaming.sybil.note}</p>
  <p>Collusion inflation: ${(gaming.collusion.baseShare*100).toFixed(1)}% → ${(gaming.collusion.inflatedShare*100).toFixed(1)}%. ${gaming.collusion.note}</p>`; }
$('export').onclick=()=>{ if(!analysis)return; const blob=new Blob([StressLab.reportMarkdown(analysis,gaming)],{type:'text/markdown'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='subnet-stress-report.md'; a.click(); };
