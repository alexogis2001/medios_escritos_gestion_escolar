// Los usuarios están en src/usuarios.js y la verificación en src/auth.js.
let SESION=null,ANALISIS_OK=false,PENDIENTE=null;
// sup puede ser un supervisor (texto), una lista (coordinadoras) o null (ve todo).
const vePor=s=>!SESION||!SESION.sup||(Array.isArray(SESION.sup)?SESION.sup.includes(s):SESION.sup===s);
const scoped=d=>(DS[d]||[]).filter(r=>vePor(r[0]));
// Una matriz está permitida si el usuario tiene chats en el mes actual o en el histórico del año.
const enHistorico=d=>typeof HIST_SUPS!=="undefined"&&(HIST_SUPS[d]||[]).some(vePor);
const datasetsPermitidos=()=>["calixta","atom"].filter(d=>scoped(d).length>0||enHistorico(d));
let R=[],ds="calixta",HM=true;
const F={s:{n:"Supervisor",i:0},a:{n:"Agente",i:1},c:{n:"Canal",i:2},e:{n:"Estatus",i:3},d:{n:"Día",i:4},r:{n:"Área",i:5},m:{n:"Mes",i:22}};
const FKS=()=>tab==="historico"?Object.keys(F):Object.keys(F).filter(k=>k!=="m");
const P=[{id:"p1",t:"Sin tipificación",sub:"Resultado vacío",sa:"Tipificación: Sistema o No tipificado",h:"Conteo de Resultado",ha:"Conteo de Tipificación",k:6},
{id:"p2",t:"Sin matrícula",sub:"ID Externo vacío",sa:"Matrícula vacía",h:"Conteo de ID Externo",ha:"Conteo de matrícula",k:7},
{id:"p3",t:"Sin etiquetas",sub:"Etiquetas vacías",h:"Conteo de Etiquetas",k:8}];
const ex={s:new Set(),a:new Set(),c:new Set(),e:new Set(),d:new Set(),r:new Set(),m:new Set()};
const closed=new Set();let sortMode="alpha",allOpen=true;
const cmp=(a,b)=>String(a).localeCompare(String(b),"es",{numeric:true});
const opts=k=>{let rows=R;if(k==="a")rows=R.filter(r=>!ex.s.has(r[0]));return [...new Set(rows.map(r=>r[F[k].i]))].sort(cmp)};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const openSet=new Set();
function bar(){
  const el=document.getElementById("bar");
  let h="";
  for(const k of FKS()){
    const o=opts(k),n=o.filter(x=>!ex[k].has(x)).length,on=n<o.length;
    h+=`<details class="f${on?" on":""}" data-k="${k}"${openSet.has(k)?" open":""}><summary>${F[k].n}: ${n===o.length?"todos":n+" de "+o.length}</summary><div class="pop"><div class="ctl"><button data-all="${k}">Todos</button><button data-none="${k}">Ninguno</button></div>${o.map(x=>`<label><input type="checkbox" data-k="${k}" value="${esc(x)}"${ex[k].has(x)?"":" checked"}>${esc(x)}</label>`).join("")}</div></details>`;
  }
  h+=`<span class="sp"></span><button class="btn o" id="srt">Orden: ${sortMode==="alpha"?"A–Z":"mayor a menor"}</button><button class="btn o" id="tg">${allOpen?"Contraer":"Expandir"} todo</button><button class="btn o" id="rs">Restablecer</button>`;
  el.innerHTML=h;
}
function rows(){return R.filter(r=>!ex.s.has(r[0])&&!ex.a.has(r[1])&&!ex.c.has(r[2])&&!ex.e.has(r[3])&&!ex.d.has(String(r[4]))&&!ex.r.has(r[5])&&!ex.m.has(String(r[22])))}
function panel(p,rs){
  const g=new Map();let tot=0;
  for(const r of rs)if(r[p.k]){tot++;if(!g.has(r[0]))g.set(r[0],new Map());const m=g.get(r[0]);m.set(r[1],(m.get(r[1])||0)+1)}
  const sum=m=>[...m.values()].reduce((a,b)=>a+b,0);
  let sups=[...g.entries()].map(([s,m])=>({s,m,t:sum(m)}));
  sups.sort(sortMode==="alpha"?(a,b)=>cmp(a.s,b.s):(a,b)=>b.t-a.t);
  const max=Math.max(1,...sups.flatMap(x=>[...x.m.values()]));
  const pct=rs.length?(tot/rs.length*100).toFixed(1):"0.0";
  let b="";
  for(const x of sups){
    const c=closed.has(p.id+x.s);
    b+=`<tr class="s${c?" c":""}" data-t="${esc(p.id+x.s)}"><td>${esc(x.s)}</td><td class="n">${x.t}</td></tr>`;
    if(!c){let ag=[...x.m.entries()];ag.sort(sortMode==="alpha"?(a,b)=>cmp(a[0],b[0]):(a,b)=>b[1]-a[1]);
      for(const [a,n] of ag)b+=`<tr class="a"><td>${esc(a)}</td><td class="n"><div class="v"><i style="width:${Math.max(3,n/max*70)}px"></i>${n}</div></td></tr>`}
  }
  return `<h2><span></span>${p.t}</h2><p>${ds==="atom"&&p.sa?p.sa:p.sub}</p><div class="big">${tot}<small>${pct}% de ${rs.length} chats filtrados</small></div>`+
  (tot?`<div class="sc"><table><thead><tr><th>Supervisor / Agente</th><th class="n">${ds==="atom"&&p.ha?p.ha:p.h}</th></tr></thead><tbody>${b}<tr class="t"><td>Suma total</td><td class="n">${tot}</td></tr></tbody></table></div>`:`<div class="empty">Sin registros con los filtros actuales.</div>`);
}
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const PAL=["#5b5bd6","#0fa89a","#f08c00","#e5487f","#8b5cf6","#3fb950","#ef5350","#2f9fd6"];
const CH={};let tab="captura",DET=[],LAST=[];
const sh=s=>s.split(" ").slice(0,2).join(" ");
function mk(id,type,labels,sets,o={}){
  if(typeof Chart==="undefined")return;
  if(CH[id])CH[id].destroy();
  Chart.defaults.color=css("--mut");Chart.defaults.borderColor=css("--line");Chart.defaults.font.family='"Plus Jakarta Sans",system-ui,sans-serif';Chart.defaults.elements.bar.borderRadius=6;Chart.defaults.plugins.legend.labels.usePointStyle=true;Chart.defaults.elements.line.borderWidth=3;Chart.defaults.elements.point.radius=3;
  const dn=type==="doughnut";
  CH[id]=new Chart(document.getElementById(id),{type,data:{labels,datasets:sets},options:Object.assign({responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:sets.length>1||dn,position:"bottom"}}},o)});
}
const cnt=(L,f)=>{const m=new Map();for(const r of L){const k=f(r);m.set(k,(m.get(k)||0)+1)}return [...m].sort((a,b)=>b[1]-a[1])};
const HB={indexAxis:"y"};
function charts1(L){
  const ks=[[6,"Sin tipificación","--c1"],[7,"Sin matrícula","--c2"],[8,"Sin etiquetas","--c3"]].filter(k=>!(ds==="atom"&&k[0]===8));
  const g=new Map();for(const r of L){if(!(r[6]||r[7]||r[8]))continue;if(!g.has(r[0]))g.set(r[0],[0,0,0,0]);const a=g.get(r[0]);a[0]+=r[6];a[1]+=r[7];a[2]+=r[8];a[3]++}
  const S=[...g].sort((a,b)=>b[1][3]-a[1][3]);
  mk("c1","bar",S.map(x=>sh(x[0])),ks.map((k,i)=>({label:k[1],data:S.map(x=>x[1][i]),backgroundColor:css(k[2])})),{indexAxis:"y",scales:{x:{stacked:true},y:{stacked:true}}});
  const dy=[...new Set(L.map(r=>+r[4]))].sort((a,b)=>a-b);
  mk("c2","line",dy.map(d=>"Día "+d),ks.map(k=>({label:k[1],data:dy.map(d=>L.filter(r=>+r[4]===d).reduce((s,r)=>s+r[k[0]],0)),borderColor:css(k[2]),backgroundColor:css(k[2]),tension:.25})));
  const T=cnt(L.filter(r=>r[6]||r[7]||r[8]),r=>r[1]).slice(0,10);
  mk("c3","bar",T.map(x=>x[0]),[{label:"Chats incompletos",data:T.map(x=>x[1]),backgroundColor:css("--c1")}],{indexAxis:"y",plugins:{legend:{display:false}}});
}
const fmt=s=>!s?"–":(s>=3600?Math.floor(s/3600)+":":"")+String(Math.floor(s%3600/60)).padStart(s>=3600?2:1,"0")+":"+String(Math.round(s%60)).padStart(2,"0");
const med=a=>{a=a.filter(x=>x>0).sort((x,y)=>x-y);return a.length?a[a.length>>1]:0};
function stats(L){const n=L.length,av=k=>n?L.reduce((s,r)=>s+r[k],0)/n:0,sm=k=>L.reduce((s,r)=>s+r[k],0);
  return{n,cer:L.filter(r=>r[3]==="Cerrado").length,ven:sm(14),t:sm(6),m:sm(7),l:sm(8),mc:av(16),ma:av(17),pr:med(L.map(r=>r[18])),ta:med(L.map(r=>r[19]))}}
const DOW=["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
const nf=n=>Number(n).toLocaleString("es-MX");
const pc=(x,n)=>n?+(x/n*100).toFixed(1):0;
const diaTxt=iso=>{const [y,m,d]=iso.split("-");return +d+" de "+MESES[+m-1].toLowerCase()+" de "+y};
/* "Resumen del año" del Histórico: indicadores y gráficas con los filtros actuales. */
function anualHist(L){
  const $=i=>document.getElementById(i);
  const ms=[...new Set(L.map(r=>r[22]))].sort(cmp),mi=new Map(ms.map((m,i)=>[m,i])),M=ms.map(()=>[]);
  for(const r of L)M[mi.get(r[22])].push(r);
  const st=M.map(stats),lab=ms.map(m=>m.slice(3)),S=stats(L),n=S.n,AT=ds==="atom";
  // Por día (toda la línea de tiempo del año)
  const dm=new Map();for(const r of L){if(!r[23])continue;const e=dm.get(r[23])||[0,0];e[0]++;if(r[14])e[1]++;dm.set(r[23],e)}
  const keys=[...dm.keys()].sort(),dias=[];
  if(keys.length){const a=keys[0].split("-").map(Number),b=keys[keys.length-1].split("-").map(Number);
    for(let t=new Date(a[0],a[1]-1,a[2]),fin=new Date(b[0],b[1]-1,b[2]);t<=fin;t.setDate(t.getDate()+1)){
      const k=t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0");dias.push([k,...(dm.get(k)||[0,0])])}}
  const ma=dias.map((_,i)=>{const w=dias.slice(Math.max(0,i-6),i+1);return +(w.reduce((s,x)=>s+x[1],0)/w.length).toFixed(1)});
  // Indicadores
  const mx=st.reduce((b,x,i)=>x.n>st[b].n?i:b,0);
  const cv=st.map((x,i)=>[i,x.n>=50?x.ven/x.n:-1]),bv=cv.reduce((b,x)=>x[1]>b[1]?x:b,[0,-1]);
  const dtop=dias.reduce((b,x)=>x[1]>b[1]?x:b,["",-1]);
  const vs=st.length>1?(st[st.length-1].n-st[st.length-2].n)/(st[st.length-2].n||1)*100:null;
  const K=[[nf(n),"Chats en el año"],[nf(S.ven)+" · "+pc(S.ven,n)+"%","Con venta (conversión)"],
    [nf(Math.round(n/(ms.length||1))),"Promedio de chats por mes"],
    [ms.length?nf(st[mx].n)+" · "+lab[mx]:"–","Mes con más chats"],
    [bv[1]>=0?(bv[1]*100).toFixed(1)+"% · "+lab[bv[0]]:"–","Mejor % de venta (mes)"],
    [vs===null?"–":`<span class="${vs>=0?"up":"dn"}">${vs>=0?"▲":"▼"} ${Math.abs(vs).toFixed(1)}%</span>`,ms.length>1?"Chats "+lab[lab.length-1]+" vs "+lab[lab.length-2]:"Variación mensual"],
    [dtop[1]>0?nf(dtop[1])+" · "+diaTxt(dtop[0]).replace(/ de \d{4}$/,""):"–","Día con más chats"],
    [nf(new Set(L.map(r=>r[1])).size),"Agentes con chats"],[fmt(S.pr),"1.ª respuesta (mediana)"]];
  $("hkp").innerHTML=K.map(k=>`<div><b>${k[0]}</b><span>${k[1]}</span></div>`).join("");
  // Gráfica general de todas las interacciones del año
  const ab=k=>{const [,m,d]=k.split("-");return +d+" "+MES_ABR[+m-1].toLowerCase()};
  mk("y1","line",dias.map(x=>ab(x[0])),[
    {label:"Chats por día",data:dias.map(x=>x[1]),borderColor:PAL[0],backgroundColor:PAL[0]+"26",fill:true,pointRadius:0,borderWidth:1.5,tension:.2},
    {label:"Promedio móvil 7 días",data:ma,borderColor:PAL[2],backgroundColor:PAL[2],pointRadius:0,borderWidth:3,tension:.35},
    {label:"Con venta",data:dias.map(x=>x[2]),borderColor:PAL[1],backgroundColor:PAL[1],pointRadius:0,borderWidth:1.5,tension:.2}],
    {interaction:{mode:"index",intersect:false},scales:{x:{ticks:{maxTicksLimit:16,maxRotation:0}},y:{beginAtZero:true}}});
  // Chats y % de venta por mes
  mk("y2","bar",lab,[{type:"bar",label:"Chats",data:st.map(x=>x.n),backgroundColor:PAL[0],yAxisID:"y"},
    {type:"line",label:"% con venta",data:st.map(x=>pc(x.ven,x.n)),borderColor:PAL[2],backgroundColor:PAL[2],yAxisID:"y1",tension:.3}],
    {scales:{y:{beginAtZero:true},y1:{position:"right",beginAtZero:true,grid:{drawOnChartArea:false},ticks:{callback:v=>v+"%"}}}});
  // Calidad de captura por mes
  const q=[[x=>x.t,"% sin tipificación",PAL[0]],[x=>x.m,"% sin matrícula",PAL[1]],...(AT?[]:[[x=>x.l,"% sin etiquetas",PAL[2]]])];
  mk("y3","line",lab,q.map(([f,l,c])=>({label:l,data:st.map(x=>pc(f(x),x.n)),borderColor:c,backgroundColor:c,tension:.3})),{scales:{y:{beginAtZero:true,ticks:{callback:v=>v+"%"}}}});
  // Primera respuesta (mediana) por mes
  mk("y4","line",lab,[{label:"1.ª respuesta (min, mediana)",data:st.map(x=>+(x.pr/60).toFixed(2)),borderColor:PAL[3],backgroundColor:PAL[3]+"26",fill:true,tension:.3}],{plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}});
  // Chats por supervisor y mes (apilado)
  const sc=cnt(L,r=>r[0]).map(x=>x[0]),top=sc.slice(0,7),sets=top.map((x,i)=>({label:sh(x),data:M.map(l=>l.filter(r=>r[0]===x).length),backgroundColor:PAL[i%8]}));
  if(sc.length>7)sets.push({label:"Otros",data:M.map(l=>l.filter(r=>!top.includes(r[0])).length),backgroundColor:"#9aa3b2"});
  mk("y5","bar",lab,sets,{scales:{x:{stacked:true},y:{stacked:true,beginAtZero:true}}});
  // Mezcla de resultados por mes (100 %)
  const rt=cnt(L,r=>r[12]).map(x=>x[0]),tr=rt.slice(0,6),rs=tr.map((x,i)=>({label:x,data:M.map(l=>pc(l.filter(r=>r[12]===x).length,l.length)),backgroundColor:PAL[i%8]}));
  if(rt.length>6)rs.push({label:"Otros",data:M.map(l=>pc(l.filter(r=>!tr.includes(r[12])).length,l.length)),backgroundColor:"#9aa3b2"});
  mk("y6","bar",lab,rs,{scales:{x:{stacked:true},y:{stacked:true,max:100,ticks:{callback:v=>v+"%"}}}});
  // Día de la semana y hora
  const dw=DOW.map(()=>[0,0]),hr=Array.from({length:24},()=>[0,0]),hm=DOW.map(()=>Array(24).fill(0));let conHora=0;
  for(const r of L){if(r[25]>=0){dw[r[25]][0]++;if(r[14])dw[r[25]][1]++}if(r[24]>=0&&r[25]>=0){hr[r[24]][0]++;hm[r[25]][r[24]]++;conHora++}}
  mk("y7","bar",DOW,[{label:"Chats",data:dw.map(x=>x[0]),backgroundColor:PAL[0]},{label:"Con venta",data:dw.map(x=>x[1]),backgroundColor:PAL[1]}]);
  $("y8").closest(".cd").hidden=!conHora;$("yh-s").hidden=!conHora;
  if(conHora){
    mk("y8","bar",hr.map((_,i)=>i+" h"),[{label:"Chats",data:hr.map(x=>x[0]),backgroundColor:PAL[7]}],{plugins:{legend:{display:false}}});
    const h0=hr.findIndex(x=>x[0]),h1=23-[...hr].reverse().findIndex(x=>x[0]),hs=Array.from({length:h1-h0+1},(_,i)=>h0+i),mxh=Math.max(1,...hm.flat());
    $("yhm").innerHTML=`<table class="hm"><thead><tr><th>Día</th>${hs.map(h=>`<th class="n">${h}</th>`).join("")}</tr></thead><tbody>${DOW.map((d,i)=>`<tr><td style="text-align:left">${d}</td>${hs.map(h=>{const v=hm[i][h];return `<td style="background:color-mix(in srgb,var(--c1) ${Math.round(v/mxh*70)}%,transparent)">${v||"–"}</td>`}).join("")}</tr>`).join("")}</tbody></table>`;
  }
  // Top 10 agentes por ventas
  const ag=cnt(L.filter(r=>r[14]),r=>r[1]).slice(0,10);
  mk("y9","bar",ag.map(x=>x[0]),[{label:"Ventas",data:ag.map(x=>x[1]),backgroundColor:PAL[5]}],{indexAxis:"y",plugins:{legend:{display:false}}});
}
const SS={tsup:[1,-1],tag:[1,-1],tmes:[-1,1]};
const COLS=["Chats","Cerrados","Con venta","% venta","Sin tipif.","Sin matrícula","Sin etiquetas","Msj. contacto","Msj. agente","1.ª resp. (mediana)"];
const vc=i=>!(ds==="atom"&&(i===6||i===7||i===8));
const cell=(i,v)=>(i===7||i===8)&&!HM?"–":i===3?v.toFixed(1)+"%":i===7||i===8?v.toFixed(1):i===9?fmt(v):v;
const row=s=>[s.n,s.cer,s.ven,s.n?s.ven/s.n*100:0,s.t,s.m,s.l,s.mc,s.ma,s.pr];
function gt(L,kf,id,lab){
  const g=new Map();for(const r of L){const k=kf(r);if(!g.has(k))g.set(k,[]);g.get(k).push(r)}
  const a=[...g].map(([k,l])=>[k,row(stats(l))]);const [ci,dr]=SS[id];
  a.sort(ci<0?(x,y)=>cmp(x[0],y[0])*dr:(x,y)=>(x[1][ci]-y[1][ci])*dr);
  const th=(i,n)=>`<th class="${i<0?"":"n"}" data-s="${i}" data-tb="${id}">${n}${ci===i?(dr<0?" ↓":" ↑"):""}</th>`;
  document.getElementById(id).innerHTML=`<table><thead><tr>${th(-1,lab)}${COLS.map((c,i)=>vc(i)?th(i,c):"").join("")}</tr></thead><tbody>${a.map(([k,v])=>`<tr><td>${esc(k)}</td>${v.map((x,i)=>vc(i)?`<td class="n">${cell(i,x)}</td>`:"").join("")}</tr>`).join("")}<tr class="t"><td>Suma total</td>${row(stats(L)).map((x,i)=>vc(i)?`<td class="n">${cell(i,x)}</td>`:"").join("")}</tr></tbody></table>`;
}
function an(L){
  const s=stats(L),n=s.n,p=x=>n?(x/n*100).toFixed(1)+"%":"–",sc=L.filter(r=>r[15]>=0);
  const K=[[n,"Chats"],[s.cer+" · "+p(s.cer),"Cerrados"],[s.ven+" · "+p(s.ven),"Con venta"],[p(n-s.t),"Con tipificación"],[p(n-s.m),"Con matrícula"],...(ds==="atom"?[]:[[p(n-s.l),"Con etiquetas"]]),...(ds==="atom"?[]:[[HM?s.mc.toFixed(1)+" / "+s.ma.toFixed(1):"n/d","Msj. contacto / agente (prom.)"]]),[fmt(s.pr),"1.ª respuesta (mediana)"],[fmt(s.ta),"Tiempo de atención (mediana)"],...(ds==="atom"?[]:[[sc.length?(sc.reduce((a,r)=>a+r[15],0)/sc.length).toFixed(0)+" · "+sc.length+" chats":"–","Score promedio"]])];
  document.getElementById("kp").innerHTML=K.map(k=>`<div><b>${k[0]}</b><span>${k[1]}</span></div>`).join("");
  const hi=tab==="historico";
  document.getElementById("hy").hidden=!hi;document.getElementById("dh").hidden=!hi;if(hi)anualHist(L);
  document.getElementById("a1h").textContent=hi?"Chats por mes":"Chats por día";
  const dy=hi?[...new Set(L.map(r=>r[22]))].sort(cmp):[...new Set(L.map(r=>+r[4]))].sort((a,b)=>a-b);
  const kd=hi?(r,d)=>r[22]===d:(r,d)=>+r[4]===d;
  mk("a1","bar",dy.map(d=>hi?d.slice(3):"Día "+d),[{label:"Chats",data:dy.map(d=>L.filter(r=>kd(r,d)).length),backgroundColor:PAL[0]},{label:"Con venta",data:dy.map(d=>L.filter(r=>kd(r,d)&&r[14]).length),backgroundColor:PAL[1]}]);
  const hb=(id,A,c)=>mk(id,"bar",A.map(x=>x[0]),[{data:A.map(x=>x[1]),backgroundColor:c}],{indexAxis:"y",plugins:{legend:{display:false}}});
  hb("a2",cnt(L,r=>r[12]),PAL[0]);hb("a3",cnt(L,r=>r[13]),PAL[2]);
  const cn=cnt(L,r=>r[2]);mk("a4","doughnut",cn.map(x=>x[0]),[{data:cn.map(x=>x[1]),backgroundColor:PAL,borderWidth:0}]);
  if(ds!=="atom"){const et=cnt(L.flatMap(r=>r[20].split(",").filter(x=>x&&x!=="Vacio").map(x=>[x])),r=>r[0]).slice(0,12);hb("a5",et,PAL[3]);
  const sg=cnt(sc,r=>r[15]).sort((a,b)=>a[0]-b[0]);mk("a6","bar",sg.map(x=>x[0]),[{data:sg.map(x=>x[1]),backgroundColor:PAL[4]}],{plugins:{legend:{display:false}}})}
  PML=pmCount(L);pmLim=50;
  hb("a7",PML.slice(0,12).map(x=>[x.t.length>48?x.t.slice(0,47)+"…":x.t,x.n]),PAL[5]);
  const nm=ds==="atom"?"Primer mensaje":"Primer mensaje (V2)";
  document.getElementById("pmh").textContent=nm+" · top 12";document.getElementById("pmt").textContent=nm;pmTable();
  gt(L,r=>r[0],"tsup","Supervisor");gt(L,r=>r[1],"tag","Agente");if(hi)gt(L,r=>r[22],"tmes","Mes");wk(L);
  const rs=cnt(L,r=>r[12]).map(x=>x[0]),ss=[...new Set(L.map(r=>r[0]))].sort(cmp),m={};
  for(const r of L){const k=r[12]+"|"+r[0];m[k]=(m[k]||0)+1}const mx=Math.max(1,...Object.values(m));
  document.getElementById("tpv").innerHTML=`<table class="hm"><thead><tr><th>Resultado</th>${ss.map(x=>`<th class="n">${esc(sh(x))}</th>`).join("")}<th class="n">Total</th></tr></thead><tbody>${rs.map(a=>`<tr><td style="text-align:left">${esc(a)}</td>${ss.map(x=>{const v=m[a+"|"+x]||0;return `<td style="background:color-mix(in srgb,var(--c1) ${Math.round(v/mx*55)}%,transparent)">${v||""}</td>`}).join("")}<td><b>${L.filter(r=>r[12]===a).length}</b></td></tr>`).join("")}</tbody></table>`;
}
const HR={},HPROM={};let SRC="";
const VER="20261202b";
const cargaScript=src=>new Promise((ok,no)=>{const e=document.createElement("script");e.src=src;e.onload=ok;e.onerror=()=>no(new Error(src));document.head.appendChild(e)});
/* Histórico: un archivo por matriz y mes (assets/hist/<matriz>_<AAAA-MM>.js), cargados al abrir la pestaña. */
async function cargarHist(d){
  const st=document.getElementById("hst");
  if(typeof HIST_IDX==="undefined")await cargaScript("assets/hist/index.js?v="+VER);
  const ix=HIST_IDX[d]||[];let n=0;
  const pinta=()=>{st.textContent=`Cargando el histórico del año… ${n} de ${ix.length} meses`};pinta();
  await Promise.all(ix.map(x=>HIST[d][x.m]?(n++,pinta()):cargaScript(`assets/hist/${d}_${x.m}.js?v=${VER}`).then(()=>{n++;pinta()})));
  const out=[];
  for(const x of ix){const mm=+x.m.slice(5);for(const r of HIST[d][x.m]||[]){
    const f=/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):\d{2})?/.exec(r[10]||""),mo=f?+f[2]:mm,z=n=>String(n).padStart(2,"0");
    r[22]=z(mo)+" "+MESES[mo-1];
    if(f){r[23]=f[3]+"-"+z(mo)+"-"+z(+f[1]);r[24]=f[4]!=null?+f[4]:-1;r[25]=(new Date(+f[3],mo-1,+f[1]).getDay()+6)%7}else{r[23]="";r[24]=-1;r[25]=-1}
    out.push(r)}}
  HR[d]=out;
}
const histScoped=d=>(HR[d]||[]).filter(r=>vePor(r[0]));
function poblarMesesHist(){
  document.getElementById("wkm").innerHTML='<option value="todos">Todos los meses</option>'+[...new Set(R.map(MES_NUM))].sort((a,b)=>a-b).map(m=>`<option value="${m}">${MESES[m]}</option>`).join("");
}
function show(){
  if(!SESION)return;
  const h=location.hash.slice(1),perm=datasetsPermitidos();
  let nd=h.startsWith("atom")?"atom":"calixta";if(!perm.includes(nd))nd=perm[0];
  tab=h.endsWith("analisis")?"analisis":h.endsWith("historico")?"historico":"captura";
  if((tab==="analisis"||tab==="historico")&&!ANALISIS_OK){PENDIENTE=nd+"-"+tab;location.hash=nd+"-captura";abrirPw();return}
  const $=i=>document.getElementById(i);
  const cargando=tab==="historico"&&!HR[nd];
  if(cargando&&!HPROM[nd]){HPROM[nd]=cargarHist(nd).then(()=>show()).catch(()=>{HPROM[nd]=null;$("hst").textContent="No se pudo cargar el histórico. Revisa tu conexión y vuelve a abrir esta pestaña."})}
  if(!cargando){
    const src=nd+":"+(tab==="historico"?"h":"n");
    if(src!==SRC){SRC=src;ds=nd;R=tab==="historico"?histScoped(nd):scoped(nd);for(const k in ex)ex[k].clear();closed.clear();openSet.clear();allOpen=true;lim=100;$("q").value="";if(tab==="historico")poblarMesesHist();bar()}
    HM=R.some(r=>r[16]||r[17]);
  }
  const dd=cargando?nd:ds;
  $("lk8").hidden=dd==="atom";$("wks").hidden=dd==="atom";$("ca5").hidden=dd==="atom";$("ca6").hidden=dd==="atom";
  $("tmes-s").hidden=tab!=="historico";$("wkm-l").hidden=tab!=="historico";
  $("v1").hidden=tab!=="captura";$("v2").hidden=tab==="captura";
  $("hst").hidden=!cargando;$("v2c").hidden=cargando;$("bar").hidden=cargando;
  $("eb").textContent="Matriz "+(dd==="atom"?"Atom":"Calixta")+" · "+(tab==="historico"?"Histórico del año":"Control de calidad de captura");
  $("t1").href="#"+dd+"-captura";$("t2").href="#"+dd+"-analisis";$("t3").href="#"+dd+"-historico";$("d1").href="#calixta-"+tab;$("d2").href="#atom-"+tab;
  $("t1").toggleAttribute("aria-current",tab==="captura");$("t2").toggleAttribute("aria-current",tab==="analisis");$("t3").toggleAttribute("aria-current",tab==="historico");
  $("d1").toggleAttribute("aria-current",dd==="calixta");$("d2").toggleAttribute("aria-current",dd==="atom");
  if(cargando){$("ttl").textContent="Funnel prospección Upselling · Histórico";$("sub").textContent="";return}
  draw()}
addEventListener("hashchange",show);
const LKS={calixta:"https://utelvars.calixtachat.com/messenger/#!/",atom:"https://app.atomchat.io/conversations/"};const LK=()=>LKS[ds];
function xl(sheets,name,hl){
  if(typeof XLSX==="undefined"){alert("No se pudo cargar la librería de Excel. Revisa tu conexión a internet.");return}
  const wb=XLSX.utils.book_new();
  for(const [n,A] of sheets){
    const ws=XLSX.utils.aoa_to_sheet(A);
    ws["!cols"]=A[0].map((_,i)=>({wch:Math.min(48,Math.max(10,...A.slice(0,200).map(r=>String(r[i]==null?"":r[i]).length)))}));
    if(n===sheets[0][0]&&hl!=null)for(let i=1;i<A.length;i++){const c=ws[XLSX.utils.encode_cell({r:i,c:hl})];if(c)c.l={Target:c.v}}
    XLSX.utils.book_append_sheet(wb,ws,n);
  }
  XLSX.writeFile(wb,name);
}
const ORIG={};
async function loadOrig(){
  if(ORIG[ds])return ORIG[ds];
  const el=document.getElementById("orig-"+ds);
  if(el){ORIG[ds]=JSON.parse(el.textContent);return ORIG[ds]}
  await new Promise((ok,no)=>{const s=document.createElement("script");s.src="assets/orig_"+ds+".js?v=20261124d";s.onload=ok;s.onerror=no;document.head.appendChild(s)});
  return ORIG[ds];
}
function origFiltrado(O){if(!SESION||!SESION.sup)return O.r;const i=O.h.indexOf(ds==="atom"?"supervisor":"Supervisor");return O.r.filter(r=>vePor(r[i]))}
async function xo(){
  const b=document.getElementById("xo"),tx=b.textContent;b.disabled=true;b.textContent="Preparando…";
  try{const O=await loadOrig();await xl([["Dataset original",[O.h,...origFiltrado(O)]]],"dataset_original_"+ds+".xlsx")}
  catch(e){alert("No se pudo cargar el dataset original.")}
  finally{b.disabled=false;b.textContent=tx}
}
async function xoHist(){
  const b=document.getElementById("xo"),tx=b.textContent;
  const labs=[...new Set(LAST.map(r=>r[22]))].sort(cmp),ix=HIST_IDX[ds]||[];
  const meses=labs.map(l=>({l,k:HIST_ANIO+"-"+l.slice(0,2)})).filter(x=>ix.some(i=>i.m===x.k));
  const filas=meses.reduce((a,x)=>a+ix.find(i=>i.m===x.k).orig,0);
  if(!meses.length){alert("No hay meses para exportar con los filtros actuales.");return}
  if(filas>40000&&!confirm(`Se exportarán ${filas.toLocaleString("es-MX")} filas de ${meses.length} meses. Puede tardar y pesar bastante. Si solo necesitas un mes, filtra por Mes antes de exportar. ¿Continuar?`))return;
  b.disabled=true;
  try{
    const hojas=[];let n=0;
    for(const x of meses){
      b.textContent=`Preparando… ${++n} de ${meses.length}`;
      if(!ORIGH[ds][x.k])await cargaScript(`assets/hist/orig_${ds}_${x.k}.js?v=${VER}`);
      const O=ORIGH[ds][x.k];hojas.push([x.l.slice(3)+" "+HIST_ANIO,[O.h,...origFiltrado(O)]]);
    }
    await new Promise(r=>setTimeout(r,30));
    await xl(hojas,"dataset_original_historico_"+ds+"_"+HIST_ANIO+".xlsx");
  }catch(e){alert("No se pudo cargar el dataset original.")}
  finally{b.disabled=false;b.textContent=tx}
}
const MESES=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const MES_ABR=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
/* Mes en pantalla: el que más se repite en "Fecha de inicio" (dd/mm/aaaa). Si no hay datos, el mes actual. */
function mesDe(L){
  const c=new Map();
  for(const r of L){const m=/(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(r[10]||"");if(m){const k=m[3]+"-"+m[2];c.set(k,(c.get(k)||0)+1)}}
  let y,mo;
  if(c.size){const k=[...c.entries()].sort((a,b)=>b[1]-a[1])[0][0].split("-");y=+k[0];mo=+k[1]-1}
  else{const h=new Date();y=h.getFullYear();mo=h.getMonth()}
  return{y,mo,nombre:MESES[mo],abr:MES_ABR[mo],ult:new Date(y,mo+1,0).getDate()};
}
let MES=mesDe([]);
let WKS=[],SEM=[];
/* Semanas de lunes a domingo contando desde el día 1 del mes: la primera semana empieza el día 1
   (caiga en el día que caiga) y termina en el primer domingo; las siguientes van de lunes a domingo
   y la última termina el último día del mes. Ej. si el 1 es martes: 1–6, 7–13, 14–20, 21–27, 28–31. */
function semanasDelMes(y,mo){
  const ult=new Date(y,mo+1,0).getDate(),out=[];let ini=1;
  while(ini<=ult){
    const dow=new Date(y,mo,ini).getDay(),aDom=dow===0?0:7-dow,fin=Math.min(ult,ini+aDom);
    out.push({n:out.length+1,ini,fin});ini=fin+1;
  }
  return out;
}
const rango=s=>s.ini===s.fin?String(s.ini):s.ini+"–"+s.fin;
const unir=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" y "+a[a.length-1];
function armarSemanas(){SEM=semanasDelMes(MES.y,MES.mo);WKS=SEM.map(s=>["Semana "+s.n,rango(s)])}
armarSemanas();
const wkOf=d=>{const i=SEM.findIndex(s=>d>=s.ini&&d<=s.fin);return i<0?SEM.length-1:i};
const WD={s:["Supervisor",0],a:["Agente",1],c:["Canal",2],e:["Estatus",3],r:["Área",5],x:["Resultado",12],z:["Razón de cierre",13]};
let WKX=[];
const SEMC={};
const semDe=(mo)=>SEMC[mo]||(SEMC[mo]=semanasDelMes(HIST_ANIO,mo));
const MES_NUM=r=>parseInt(r[22],10)-1;
function wk(L){
  if(ds==="atom")return;
  const hist=tab==="historico";
  const k1=document.getElementById("wk1").value;let k2=document.getElementById("wk2").value;if(k2===k1)k2="n";
  const sel=hist?document.getElementById("wkm").value:"todos";
  if(hist&&sel!=="todos")L=L.filter(r=>MES_NUM(r)===+sel);
  // Columnas: una por semana (en histórico, las semanas de cada mes presente)
  let cols=[];
  if(hist){
    const ms=[...new Set(L.map(MES_NUM))].sort((x,y)=>x-y);
    for(const m of ms)for(const w of semDe(m))cols.push({k:m+"-"+(w.n-1),m,nom:"Semana "+w.n,rng:rango(w),w});
  }else cols=SEM.map((w,i)=>({k:String(i),m:MES.mo,nom:"Semana "+w.n,rng:rango(w),w}));
  const kix=new Map(cols.map((c,i)=>[c.k,i])),N=cols.length;
  const colDe=r=>{if(!hist)return wkOf(+r[4]);const m=MES_NUM(r),i=semDe(m).findIndex(w=>+r[4]>=w.ini&&+r[4]<=w.fin);return kix.get(m+"-"+(i<0?semDe(m).length-1:i))};
  const i1=WD[k1][1],i2=k2==="n"?-1:WD[k2][1],m=new Map(),z=()=>Array(N).fill(0);
  for(const r of L){const w=colDe(r),a=r[i1];if(!m.has(a))m.set(a,{w:z(),t:0,s:new Map()});const e=m.get(a);e.w[w]++;e.t++;
    if(i2>=0){const b=r[i2];if(!e.s.has(b))e.s.set(b,{w:z(),t:0});const f=e.s.get(b);f.w[w]++;f.t++}}
  const G=[...m].sort((a,b)=>cmp(a[0],b[0]));
  const all=[];for(const [,e] of G){if(i2>=0)for(const f of e.s.values())all.push(...f.w);else all.push(...e.w)}
  const mx=all.reduce((a,b)=>Math.max(a,b),1),tw=z();
  const sh=v=>v?`style="background:color-mix(in srgb,var(--c1) ${Math.round(v/mx*55)}%,transparent)"`:"";
  const cells=(w,t)=>w.map(v=>`<td class="n" ${sh(v)}>${v||"–"}</td>`).join("")+`<td class="n"><b>${t}</b></td>`;
  const nomX=c=>(hist?MES_ABR[c.m]+" · ":"")+c.nom+" ("+c.rng+")";
  let b="";WKX=[[WD[k1][0],i2>=0?WD[k2][0]:"",...cols.map(nomX),"Total"]];
  for(const [a,e] of G){
    e.w.forEach((v,i)=>tw[i]+=v);
    b+=`<tr class="${i2>=0?"s":"a"}" style="cursor:default"><td>${esc(a)}</td>${cells(e.w,e.t)}</tr>`;
    WKX.push([a,i2>=0?"(total)":"",...e.w,e.t]);
    if(i2>=0)for(const [c,f] of [...e.s].sort((x,y)=>y[1].t-x[1].t)){b+=`<tr class="a"><td>${esc(c)}</td>${cells(f.w,f.t)}</tr>`;WKX.push([a,c,...f.w,f.t])}
  }
  const T=tw.reduce((x,y)=>x+y,0);
  b+=`<tr class="t"><td>Suma total</td>${tw.map(v=>`<td class="n">${v}</td>`).join("")}<td class="n">${T}</td></tr>`;
  WKX.push(["Suma total","",...tw,T]);
  let head;
  if(hist){
    const gr=[];for(const c of cols){const g=gr[gr.length-1];if(g&&g.m===c.m)g.n++;else gr.push({m:c.m,n:1})}
    head=`<tr><th rowspan="2">${WD[k1][0]}</th>${gr.map(g=>`<th class="n" colspan="${g.n}" style="text-align:center">${MESES[g.m]}</th>`).join("")}<th class="n" rowspan="2">Total</th></tr><tr>${cols.map(c=>`<th class="n">${c.nom}<small>${c.rng}</small></th>`).join("")}</tr>`;
    document.getElementById("wkp").textContent="Cuenta de chats por semana de cada mes, de lunes a domingo y contando desde el día 1 (la primera y la última semana de cada mes pueden quedar incompletas). Usa el selector para ver un solo mes. Elige cómo agrupar las filas.";
  }else{
    head=`<tr><th>${WD[k1][0]}</th>${cols.map(c=>`<th class="n">${c.nom}<small>${c.rng} ${MES.abr}</small></th>`).join("")}<th class="n">Total</th></tr>`;
    document.getElementById("wkp").textContent=`Cuenta de chats por semana, de lunes a domingo y contando desde el día 1 de ${MES.nombre.toLowerCase()}: ${unir(SEM.map(rango))}. La primera y la última semana pueden quedar incompletas. Elige cómo agrupar las filas.`;
  }
  document.getElementById("wkt").innerHTML=`<table><thead>${head}</thead><tbody>${b}</tbody></table>`;
}
const YN=v=>v?"Sí":"";
const AT=()=>ds==="atom";
let PML=[],pmLim=50;
function pmCount(L){const m=new Map();for(const r of L){const raw=r[21]||"(sin mensaje)",k=raw.toLowerCase(),e=m.get(k);if(e)e.n++;else m.set(k,{t:raw,n:1})}return [...m.values()].sort((a,b)=>b.n-a.n)}
function pmTable(){
  const q=document.getElementById("pmq").value.trim().toLowerCase(),tot=LAST.length;
  const A=q?PML.filter(x=>x.t.toLowerCase().includes(q)):PML;
  document.getElementById("pmsub").textContent=`${PML.length} mensajes distintos en ${tot} chats${q?" · "+A.length+" coinciden con la búsqueda":""}. Se agrupan sin distinguir mayúsculas${ds==="atom"?" y el nombre del contacto aparece como {nombre}":""}.`;
  document.getElementById("pmtb").innerHTML=A.length?`<div class="sc"><table><thead><tr><th>#</th><th>Mensaje</th><th class="n">Chats</th><th class="n">% del total</th></tr></thead><tbody>${A.slice(0,pmLim).map((x,i)=>`<tr><td>${i+1}</td><td title="${esc(x.t)}">${esc(x.t)}</td><td class="n">${x.n}</td><td class="n">${tot?(x.n/tot*100).toFixed(1):"0.0"}%</td></tr>`).join("")}</tbody></table></div>`+(A.length>pmLim?`<div class="more"><button class="btn o" id="pmm">Mostrar más (${A.length-pmLim} restantes)</button></div>`:""):`<div class="empty">Sin mensajes con los filtros actuales.</div>`;
}
function xd(){
  const H=["Chat ID","Supervisor","Agente","Contacto","Canal","Estatus","Fecha de inicio","Área","Falta tipificación","Falta matrícula"];if(!AT())H.push("Falta etiquetas");H.push("Liga");
  const A=[H,...DET.map(r=>{const o=[r[9],r[0],r[1],r[11],r[2],r[3],r[10],r[5],YN(r[6]),YN(r[7])];if(!AT())o.push(YN(r[8]));o.push(LK()+r[9]);return o})];
  xl([["Chats incompletos",A]],"chats_incompletos_"+ds+".xlsx",H.length-1);
}
function xaBtn(){
  const b=document.getElementById("xa"),tx=b.textContent;b.disabled=true;b.textContent="Preparando…";
  setTimeout(()=>{try{xa()}catch(e){alert("No se pudo generar el Excel: "+e.message)}finally{b.disabled=false;b.textContent=tx}},40);
}
function xa(){
  const hi=tab==="historico";
  const idx=COLS.map((_,i)=>i).filter(vc);
  const f=v=>idx.map(i=>{const x=v[i];return i===9?fmt(x):i===3||i===7||i===8?+x.toFixed(1):x});
  const g=(kf,lab,src=LAST)=>{const m=new Map();for(const r of src){const k=kf(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}
    return [[lab,...idx.map(i=>COLS[i])],...[...m].sort((a,b)=>cmp(a[0],b[0])).map(([k,l])=>[k,...f(row(stats(l)))]),["Suma total",...f(row(stats(src)))]]};
  const H=["Chat ID","Supervisor","Agente","Contacto","Canal","Estatus","Día","Fecha de inicio","Área","Resultado","Razón de cierre","Con venta","Score","Msj. contacto","Msj. agente","1.ª respuesta (seg)","Tiempo de atención (seg)","Etiquetas","Primer mensaje","Sin tipificación","Sin matrícula"];if(!AT())H.push("Sin etiquetas");H.push("Liga");
  const C=[H,...LAST.map(r=>{const o=[r[9],r[0],r[1],r[11],r[2],r[3],+r[4],r[10],r[5],r[12],r[13],YN(r[14]),r[15]<0?"":r[15],r[16],r[17],r[18],r[19],r[20],r[21],YN(r[6]),YN(r[7])];if(!AT())o.push(YN(r[8]));o.push(LK()+r[9]);return o})];
  if(hi){C[0].splice(7,0,"Mes");for(let i=1;i<C.length;i++)C[i].splice(7,0,LAST[i-1][22])}
  const tot=LAST.length,M=[["Primer mensaje","Chats","% del total"],...pmCount(LAST).map(x=>[x.t,x.n,tot?+(x.n/tot*100).toFixed(1):0])];
  xl([["Por supervisor",g(r=>r[0],"Supervisor")],["Por agente",g(r=>r[1],"Agente")],["Por canal",g(r=>r[2],"Canal")],...(hi?[["Por mes",g(r=>r[22],"Mes")],["Por fecha",g(r=>r[23]||"Sin fecha","Fecha")],["Por día de la semana",g(r=>r[25]>=0?(r[25]+1)+" "+DOW[r[25]]:"Sin fecha","Día de la semana")],["Por hora",g(r=>String(r[24]).padStart(2,"0")+" h","Hora",LAST.filter(r=>r[24]>=0))]]:[["Por día",g(r=>+r[4],"Día")]]),["Por resultado",g(r=>r[12],"Resultado")],...(AT()?[]:[["Por semana",WKX]]),["Primer mensaje",M],["Todos los chats",C]],hi?"historico_funnel_upselling_"+ds+"_"+HIST_ANIO+".xlsx":"analisis_funnel_upselling_"+ds+".xlsx");
}
let lim=100;
function detail(rs){
  const ks=[...document.querySelectorAll(".dk:checked")].map(x=>+x.value);
  const q=document.getElementById("q").value.trim().toLowerCase();
  let L=rs.filter(r=>ks.some(k=>r[k]));
  if(q)L=L.filter(r=>[r[9],r[0],r[1],r[11]].join(" ").toLowerCase().includes(q));
  L.sort((a,b)=>String(b[9]).localeCompare(String(a[9]),"es",{numeric:true}));DET=L;
  document.getElementById("dsub").textContent=`${L.length} chats con al menos un dato vacío según los filtros. El ID abre el chat en ${ds==="atom"?"Atom":"Calixta"}.`;
  const lb={6:"Tipificación",7:"Matrícula",8:"Etiquetas"};
  const body=L.slice(0,lim).map(r=>`<tr><td><a href="${LK()}${r[9]}" target="_blank" rel="noopener">${r[9]}</a></td><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[11])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td><td>${esc(r[10])}</td><td>${[6,7,8].filter(k=>r[k]).map(k=>`<span class="tg k${k}">${lb[k]}</span>`).join("")}</td><td><a href="${LK()}${r[9]}" target="_blank" rel="noopener">${LK()}${r[9]}</a></td></tr>`).join("");
  document.getElementById("dtb").innerHTML=L.length?`<div class="sc"><table><thead><tr><th>Chat ID</th><th>Supervisor</th><th>Agente</th><th>Contacto</th><th>Canal</th><th>Estatus</th><th>Fecha de inicio</th><th>Falta</th><th>Liga</th></tr></thead><tbody>${body}</tbody></table></div>`+(L.length>lim?`<div class="more"><button class="btn o" id="mr">Mostrar más (${Math.min(100,L.length-lim)} de ${L.length-lim} restantes)</button></div>`:""):`<div class="empty">Sin chats con los filtros actuales.</div>`;
}
function draw(){
  if(!SESION)return;
  const rs=rows();LAST=rs;
  const _t=document.getElementById("ttl"),sub=document.getElementById("sub");
  if(tab==="historico"){
    const ms=[...new Set(R.map(r=>r[22]))].sort(cmp);
    if(_t)_t.textContent=`Funnel prospección Upselling · Histórico ${HIST_ANIO}`;
    document.title=`Funnel Upselling · Histórico ${HIST_ANIO}`;
    sub.textContent=`${rs.length} de ${R.length} chats · ${ms.length?ms[0].slice(3).toLowerCase()+" a "+ms[ms.length-1].slice(3).toLowerCase():"sin datos"} de ${HIST_ANIO}`;
    an(rs);return;
  }
  MES=mesDe(R);armarSemanas();
  if(_t)_t.textContent=`Funnel prospección Upselling · ${MES.nombre} ${MES.y}`;
  document.title=`Funnel Upselling · Calidad de captura · ${MES.nombre} ${MES.y}`;
  sub.textContent=R.length?`${rs.length} de ${R.length} chats · 1 al ${R.reduce((m,r)=>Math.max(m,+r[4]),0)} de ${MES.nombre.toLowerCase()} · toca un supervisor para contraer sus agentes`:`Aún no hay chats tuyos en ${MES.nombre.toLowerCase()} · consulta el Histórico del año`;
  if(tab==="captura"){
    for(const p of P)document.getElementById(p.id).innerHTML=panel(p,rs);document.getElementById("p3").hidden=ds==="atom";
    lim=100;detail(rs);charts1(rs);
  }else an(rs);
}
function all(){bar();draw()}
document.addEventListener("toggle",e=>{const d=e.target;if(d.dataset&&d.dataset.k&&d.tagName==="DETAILS"){d.open?openSet.add(d.dataset.k):openSet.delete(d.dataset.k)}},true);
document.addEventListener("click",e=>{
  const t=e.target;
  if(t.dataset.all){ex[t.dataset.all].clear();all();return}
  if(t.dataset.none){opts(t.dataset.none).forEach(x=>ex[t.dataset.none].add(x));all();return}
  if(t.id==="pmm"){pmLim+=100;pmTable();return}
  if(t.id==="xd"){xd();return}
  if(t.id==="xo"){tab==="historico"?xoHist():xo();return}
  if(t.id==="xa"){xaBtn();return}
  if(t.id==="mr"){lim+=100;detail(rows());return}
  if(t.id==="srt"){sortMode=sortMode==="alpha"?"desc":"alpha";all();return}
  if(t.id==="tg"){allOpen=!allOpen;closed.clear();if(!allOpen)for(const p of P)for(const r of R)closed.add(p.id+r[0]);all();return}
  if(t.id==="rs"){for(const k in ex)ex[k].clear();closed.clear();allOpen=true;all();return}
  const th=t.closest&&t.closest("th[data-s]");if(th){const i=+th.dataset.s,id=th.dataset.tb,c=SS[id];SS[id]=c[0]===i?[i,-c[1]]:[i,i<0?1:-1];draw();return}
  const tr=t.closest&&t.closest("tr.s");
  if(tr){const k=tr.dataset.t;closed.has(k)?closed.delete(k):closed.add(k);draw()}
});
document.addEventListener("change",e=>{
  const t=e.target;if(t.classList.contains("dk")){lim=100;detail(rows());return}if(t.type!=="checkbox")return;
  const k=t.dataset.k;t.checked?ex[k].delete(t.value):ex[k].add(t.value);all();
});
document.getElementById("q").addEventListener("input",()=>{lim=100;detail(rows())});
document.getElementById("pmq").addEventListener("input",()=>{pmLim=50;pmTable()});
for(const id of ["wk1","wk2","wkm"])document.getElementById(id).addEventListener("change",()=>wk(LAST));

// ===== Inicio de sesión =====
// Se entra con el usuario. La contraseña se pide al abrir "Análisis general".
const SES_KEY="funnel_sesion",OK_KEY="funnel_analisis",REM_KEY="funnel_usuario";
const $i=id=>document.getElementById(id);
const ses={get:k=>{try{return sessionStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{sessionStorage.setItem(k,v)}catch(e){}},del:k=>{try{sessionStorage.removeItem(k)}catch(e){}}};
const rec={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
let pwTimer=null;
function iniciar(restaurar){
  const perm=datasetsPermitidos();
  ds=perm[0];
  if(restaurar){const h=location.hash.slice(1);for(const d of perm)if(h.startsWith(d))ds=d}
  R=scoped(ds);ANALISIS_OK=restaurar&&ses.get(OK_KEY)===SESION.usuario;
  $i("d1").hidden=!perm.includes("calixta");
  $i("d2").hidden=!perm.includes("atom");
  $i("who").textContent=SESION.nombre;
  $i("ses").hidden=false;
  $i("ov").hidden=true;
  if(restaurar&&/-(captura|analisis|historico)$/.test(location.hash)){bar();show()}
  else{location.hash=ds+"-captura";bar();show()}
}
function lgError(t){
  $i("lg-err").textContent=t;
  const f=$i("lg-form");f.classList.add("bad");f.classList.remove("shake");void f.offsetWidth;f.classList.add("shake");
}
function entrar(e){
  if(e)e.preventDefault();
  const u=$i("lg-user").value.trim(),f=$i("lg-form");
  f.classList.remove("bad","shake");$i("lg-err").textContent="";
  if(!u){lgError("Escribe tu usuario.");$i("lg-user").focus();return}
  const go=$i("lg-go");go.disabled=true;go.classList.add("load");
  setTimeout(()=>{
    go.classList.remove("load");go.disabled=false;
    const d=Auth.existe(USUARIOS,u);
    if(!d){lgError("Usuario no encontrado. Revisa que esté bien escrito.");$i("lg-user").select();return}
    SESION=d;
    if(!datasetsPermitidos().length){SESION=null;lgError("Este usuario aún no tiene datos asignados. Avisa al administrador.");return}
    if($i("lg-rem").checked)rec.set(REM_KEY,d.usuario);else rec.del(REM_KEY);
    ses.set(SES_KEY,d.usuario);ses.del(OK_KEY);
    $i("lg-user").value="";
    iniciar(false);
  },320);
}
// ----- Contraseña de Análisis general -----
function pwBloqueo(){
  const go=$i("pw-go"),ms=Auth.bloqueadoMs();
  clearInterval(pwTimer);
  if(ms<=0){go.disabled=false;return false}
  go.disabled=true;
  const t=()=>{const r=Auth.bloqueadoMs();if(r<=0){clearInterval(pwTimer);go.disabled=false;$i("pw-err").textContent="";return}
    $i("pw-err").textContent=`Demasiados intentos fallidos. Vuelve a intentarlo en ${Math.ceil(r/1000)} s.`};
  t();pwTimer=setInterval(t,500);return true;
}
function abrirPw(){
  $i("pw-t").textContent=/historico/.test(PENDIENTE||"")?"Histórico del año":"Análisis general";$i("pw-in").value="";$i("pw-err").textContent="";$i("pw-who").textContent=SESION.nombre.split(" ")[0];
  $i("pw-in").type="password";$i("pw-eye").setAttribute("aria-pressed","false");$i("pw-caps").hidden=true;
  $i("pw").hidden=false;pwBloqueo();setTimeout(()=>$i("pw-in").focus(),50);
}
function cerrarPw(){$i("pw").hidden=true;clearInterval(pwTimer)}
function confirmarPw(e){
  if(e)e.preventDefault();
  if(pwBloqueo())return;
  const c=$i("pw-in").value,go=$i("pw-go"),f=$i("pw-form");
  if(!c){$i("pw-err").textContent="Escribe tu contraseña.";$i("pw-in").focus();return}
  go.disabled=true;go.classList.add("load");f.classList.remove("shake");
  setTimeout(()=>{
    go.classList.remove("load");go.disabled=false;
    if(!Auth.verificar(USUARIOS,SESION.usuario,c)){
      const r=Auth.registrarFallo();
      $i("pw-in").value="";$i("pw-in").focus();void f.offsetWidth;f.classList.add("shake");
      if(r.bloqueoMs>0)pwBloqueo();
      else $i("pw-err").textContent=r.restantes<=2?`Contraseña incorrecta. Te quedan ${r.restantes} intentos.`:"Contraseña incorrecta.";
      return;
    }
    Auth.limpiarFallos();ANALISIS_OK=true;ses.set(OK_KEY,SESION.usuario);
    cerrarPw();location.hash=PENDIENTE;
  },320);
}
function salir(){ses.del(SES_KEY);ses.del(OK_KEY);location.hash="";location.reload()}
$i("lg-form").addEventListener("submit",entrar);
$i("lg-user").addEventListener("input",()=>{$i("lg-form").classList.remove("bad");$i("lg-err").textContent=""});
$i("pw-form").addEventListener("submit",confirmarPw);
$i("pw-in").addEventListener("input",()=>{if(!Auth.bloqueadoMs())$i("pw-err").textContent=""});
$i("pw-eye").addEventListener("click",()=>{
  const p=$i("pw-in"),ver=p.type==="password";p.type=ver?"text":"password";
  $i("pw-eye").setAttribute("aria-pressed",ver);$i("pw-eye").setAttribute("aria-label",ver?"Ocultar contraseña":"Mostrar contraseña");p.focus();
});
const capsChk=e=>{if(e.getModifierState)$i("pw-caps").hidden=!e.getModifierState("CapsLock")};
$i("pw-in").addEventListener("keydown",capsChk);$i("pw-in").addEventListener("keyup",capsChk);
$i("pw-in").addEventListener("blur",()=>{$i("pw-caps").hidden=true});
$i("pw-no").addEventListener("click",cerrarPw);
addEventListener("keydown",e=>{if(e.key==="Escape"&&!$i("pw").hidden)cerrarPw()});
$i("out").addEventListener("click",salir);
// Arranque: restaura la sesión de esta pestaña o prepara el formulario.
(function(){
  const u=ses.get(SES_KEY);
  if(u&&Object.prototype.hasOwnProperty.call(USUARIOS,u)){
    SESION={usuario:u,...USUARIOS[u]};
    if(datasetsPermitidos().length){iniciar(true);return}
    SESION=null;ses.del(SES_KEY);
  }
  const g=rec.get(REM_KEY);
  if(g){$i("lg-user").value=g;$i("lg-rem").checked=true}
  $i("lg-user").focus();
})();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",()=>draw());
/* Última actualización: LAST_UPDATE lo escribe update_data.py (hora de CDMX, dd/mm/aaaa hh:mm:ss) */
(function mostrarUltimaActualizacion() {
  const el = document.getElementById("ultima-actualizacion");
  if (!el) return;
  const m = typeof LAST_UPDATE !== "undefined" && /(\d+)\/(\d+)\/(\d+) (\d+):(\d+):(\d+)/.exec(LAST_UPDATE);
  if (!m) { el.textContent = "Actualización: pendiente de la próxima corrida"; return; }
  const t = Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4] + 6, +m[5], +m[6]); // CDMX = UTC-6
  const pintar = () => {
    const min = Math.max(0, Math.round((Date.now() - t) / 60000));
    const hace = min < 1 ? "justo ahora" : min < 60 ? `hace ${min} min` : min < 1440 ? `hace ${Math.floor(min / 60)} h` : `hace ${Math.floor(min / 1440)} d`;
    el.textContent = `Última actualización: ${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}/${m[3]} ${m[4].padStart(2, "0")}:${m[5]} h (CDMX) · ${hace}`;
    el.classList.toggle("old", min > 90);
  };
  pintar(); setInterval(pintar, 30000);
})();
