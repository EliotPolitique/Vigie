/* ================= V5.8 — compte espèces rémunéré au jour le jour (ex. Trade Republic) =================
   Règle : intérêt du jour = solde de fin de journée × taux annuel ÷ 365 ; intérêts du mois versés le 1er du mois suivant.
   Taux d'un jour : (1) périodes lues dans tes rapports d'intérêts (rep.rt) ; (2) au-delà du dernier rapport, taux saisi par toi ;
   (3) sinon historique de la facilité de dépôt de la BCE (dates d'effet). Le solde de fin de journée vient du moteur
   d'historique (solde actuel moins les opérations postérieures, achats et ventes du compte-titres partagé compris). */
/* facilité de dépôt BCE, date d'effet → taux (%) ; 2026 : dates d'effet confirmées par les rapports Trade Republic */
const CI_ECB=[['2023-09-20',4],['2024-06-12',3.75],['2024-09-18',3.5],['2024-10-23',3.25],['2024-12-18',3],['2025-02-05',2.75],['2025-03-12',2.5],['2025-04-23',2.25],['2025-06-11',2],['2026-06-17',2.25],['2026-09-16',2.5]];
const CI={res:{}};
const ciMonthEnd=ym=>{const y=+ym.slice(0,4),m=+ym.slice(5,7);return ym+'-'+pad(new Date(y,m,0).getDate())};
function ciIsInt(x){return !!(x.rep&&Array.isArray(x.rep.rt))||(x.c==='investIncome'&&/interest|intér[eê]t/i.test(x.l||''))}
function ciOn(a){if(!a||accCls(a)!=='cash'||a.include===false||isClosed(a))return false;
  if(a.dint&&a.dint.on===false)return false;if(a.dint&&a.dint.on)return true;
  return D().txs.some(x=>x.acc===a.id&&x.rep&&Array.isArray(x.rep.rt)&&x.rep.rt.length)}
function ciSegs(a){const L=[];D().txs.forEach(x=>{if(x.acc===a.id&&x.rep&&Array.isArray(x.rep.rt))x.rep.rt.forEach(s=>{if(Array.isArray(s)&&isFinite(+s[0])&&/^\d{4}-\d\d-\d\d$/.test(s[1]||'')&&/^\d{4}-\d\d-\d\d$/.test(s[2]||''))L.push({r:+s[0],from:s[1],to:s[2]})})});
  return L.sort((p,q)=>p.from.localeCompare(q.from))}
function ciManual(a){const v=a.dint&&a.dint.rate;return v!=null&&v!==''&&isFinite(+v)?+v:null}
function ciRateFn(a){const S=ciSegs(a);const lastTo=S.length?S[S.length-1].to:'';const man=ciManual(a);
  return d=>{for(let i=S.length-1;i>=0;i--){const s=S[i];if(d>=s.from&&d<=s.to)return {r:s.r,src:'rep'}}
    if(man!=null&&(!lastTo||d>lastTo))return {r:man,src:'man'};
    if(lastTo&&d>lastTo){let e=null;for(const [f,v] of CI_ECB){if(f>lastTo&&f<=d)e=v}return e!=null?{r:e,src:'ecb'}:{r:S[S.length-1].r,src:'last'}}
    let r=null;for(const [f,v] of CI_ECB){if(d>=f)r=v}return r!=null?{r,src:'ecb'}:{r:0,src:'none'}}}
function ciCompute(a){
  const k=hbKey()+'|'+JSON.stringify(a.dint||{})+'|'+today()+'|'+(+a.balance||0);const c=CI.res[a.id];if(c&&c.k===k)return c;
  const E=histEngine();const Sr=E.series[a.id];if(!Sr)return null;const days=E.days,arr=Sr.arr;const rate=ciRateFn(a);const td=today();
  const day=new Map();let iT=-1;
  for(let i=0;i<days.length;i++){const d=days[i];if(d===td){iT=i;break}const R=rate(d);const B=arr[i];day.set(d,{B,r:R.r,src:R.src,i:Math.max(0,B)*R.r/100/365})}
  if(iT<0)iT=days.length-1;
  const range=(f,to)=>{let g=0,n=0,bs=0,rs=0,neg=0;const rr=new Set();for(let d=f;d<=to;d=dAdd(d,1)){const x=day.get(d);if(!x)continue;g+=x.i;n++;bs+=x.B;rs+=x.r/100/365;if(x.B<-0.004)neg++;rr.add(x.r)}return {g,n,avg:n?bs/n:0,rs,neg,rates:[...rr]}};
  /* versements reçus et vérification */
  const ints=D().txs.filter(x=>x.acc===a.id&&ciIsInt(x)).sort((p,q)=>p.d.localeCompare(q.d));
  const rows=ints.map(x=>{const per=x.rep&&Array.isArray(x.rep.per)&&x.rep.per[0]&&x.rep.per[1]?x.rep.per:[ymAdd(x.d.slice(0,7),-1)+'-01',ciMonthEnd(ymAdd(x.d.slice(0,7),-1))];
    const R=range(per[0],per[1]);const b=x.rep&&isFinite(+x.rep.b)?+x.rep.b:null;const cg=r2(R.g);
    const rates=x.rep&&Array.isArray(x.rep.rt)?[...new Set(x.rep.rt.map(s=>+s[0]))]:R.rates;
    const ref=b!=null?b:+x.a;const dd=Math.abs(cg-ref);const st=R.n===0?'nohist':(dd<=0.011&&(R.neg===0||dd<0.005))?'ok':R.neg>0?'hist':'gap';
    return {d:x.d,per,g:R.g,cg,b,net:+x.a,ps:x.rep?+x.rep.ps||0:null,ir:x.rep?+x.rep.ir||0:null,diff:r2(cg-ref),ref,avg:R.avg,impl:R.rs>0?ref/R.rs:null,n:R.n,neg:R.neg,rates,st,gross:b!=null}});
  /* mois terminés sans versement */
  const covered=new Set(rows.map(r=>r.per[0].slice(0,7)));const miss=[];
  const first=rows.length?rows[0].per[0].slice(0,7):null;
  if(first){for(let ym=first;ym<td.slice(0,7);ym=ymAdd(ym,1)){if(covered.has(ym))continue;if(td<ymAdd(ym,1)+'-06')continue;const R=range(ym+'-01',ciMonthEnd(ym));if(r2(R.g)>=0.01)miss.push({ym,cg:r2(R.g),avg:R.avg})}}
  /* mois en cours */
  const ym=td.slice(0,7);const cur=range(ym+'-01',dAdd(td,-1));const end=ciMonthEnd(ym);const rem=daysBetween(td,end)+1;
  const Bt=arr[iT]||0;const rNow=rate(td);const fc=cur.g+Math.max(0,Bt)*rNow.r/100/365*rem;
  /* projection sur 12 mois au solde moyen des 90 derniers jours */
  let s90=0,n90=0;for(let i=Math.max(0,iT-90);i<iT;i++){s90+=Math.max(0,arr[i]);n90++}const avg90=n90?s90/n90:Math.max(0,Bt);
  const y12=avg90*rNow.r/100,yNow=Math.max(0,Bt)*rNow.r/100;
  /* prélèvements : ceux de ton dernier rapport (Trade Republic retient les prélèvements sociaux depuis l'automne 2026) */
  const lastRep=[...ints].reverse().find(x=>x.rep);const tx=ST().tax||{};
  const psR=lastRep&&+lastRep.rep.ps>0?(+tx.ps||18.6):0,irR=lastRep&&+lastRep.rep.ir>0?(+tx.ir||12.8):0;const netOf=g=>g*(1-(psR+irR)/100);
  const days30=[];for(let d=ym+'-01';d<td;d=dAdd(d,1)){const x=day.get(d);if(x)days30.push({d,...x})}
  const res={k,rows,miss,cur:{g:cur.g,n:cur.n,avg:cur.avg,days:days30,to:dAdd(td,-1)},fc,end,pay:dAdd(end,1),rem,Bt,rNow,y12,yNow,avg90,psR,irR,netOf,
    ok:rows.filter(r=>r.st==='ok').length,gap:rows.filter(r=>r.st==='gap').length,hist:rows.filter(r=>r.st==='hist').length,segs:ciSegs(a).length};
  CI.res[a.id]=res;return res}

/* ---------- affichage ---------- */
const ciM=(v,d)=>moneyT(v,d==null?2:d);
/* montants inférieurs au centime (intérêt d'un jour) : moneyT les arrondit à 0 */
const ciX=(v,d)=>{if(priv())return moneyT(v,2);if(!isFinite(v))return '—';return nfmt('m'+d+ST().cur,{style:'currency',currency:ST().cur,minimumFractionDigits:d,maximumFractionDigits:d}).format(v)};
const ciSrcT=s=>t('ci.src.'+s);
function ciCardHTML(a){if(!ciOn(a))return '';let C;try{C=ciCompute(a)}catch(e){console.error(e);return ''}if(!C)return '';
  const open=S.ui.ciOpen||{};const td=today();
  const kp=`<div class="kpis k4" style="margin:12px 0 0">
    ${kpi(t('ci.k.cur',{m:monthT(td.slice(0,7))}),esc(ciM(C.cur.g,2)),esc(t('ci.k.curS',{d:dateT(C.cur.to,'short'),n:ciM(C.netOf(C.cur.g),2)})))}
    ${kpi(t('ci.k.pay',{d:dateT(C.pay,'short')}),esc('≈ '+ciM(C.fc,2)),esc(t('ci.k.payS',{n:ciM(C.netOf(C.fc),2)})))}
    ${kpi(t('ci.k.y'),esc(ciM(C.y12,2)),esc(t('ci.k.yS',{v:ciM(C.avg90,2)})))}
    ${kpi(t('ci.k.chk'),`<span class="${C.gap?'warn':C.hist?'':'good'}">${esc(t('ci.k.chkV',{o:C.ok,n:C.rows.length}))}</span>`,esc(C.gap?t('ci.k.chkGap',{n:C.gap}):C.hist?t('ci.k.chkHist',{n:C.hist}):t('ci.k.chkOk')))}</div>`;
  /* calcul du mois en cours, jour par jour */
  const dRows=C.cur.days.map(x=>`<tr><td>${esc(dateT(x.d,'short'))}</td><td>${esc(ciM(x.B,2))}${x.B<-0.004?' <span class="warn">*</span>':''}</td><td class="cx">${esc(pctT(x.r/100,2))}</td><td>${esc(ciX(x.i,5))}</td></tr>`).join('');
  const mDet=`<details class="lvd"${open.m?' open':''} data-ci="m"><summary>${esc(t('ci.mT',{m:monthT(td.slice(0,7))}))}</summary>
    <p class="note" style="margin:8px 0">${esc(t('ci.rule'))}</p>
    ${dRows?`<div class="lvt"><table><thead><tr><th>${esc(t('ti.col.date'))}</th><th>${esc(t('ci.th.bal'))}</th><th class="cx">${esc(t('ci.th.r'))}</th><th>${esc(t('ci.th.i'))}</th></tr></thead><tbody>${dRows}</tbody>
    <tfoot><tr><td><b>${esc(t('ci.tot'))}</b></td><td>${esc(t('ci.avg',{v:ciM(C.cur.avg,2)}))}</td><td class="cx"></td><td><b>${esc(ciX(C.cur.g,5))}</b></td></tr></tfoot></table></div>`:`<p class="note">${esc(t('ci.noDay'))}</p>`}
    <p class="note" style="margin:8px 0 0">${esc(t('ci.fc',{b:ciM(C.Bt,2),r:pctT(C.rNow.r/100,2),n:C.rem,e:dateT(C.end,'short'),v:ciM(C.fc,2),p:dateT(C.pay,'short')}))}</p></details>`;
  /* vérification de chaque versement */
  const vr=[...C.rows].reverse().map(r=>{const stc=r.st==='ok'?'good':r.st==='gap'?'warn':'muted';
    const full=r.per[0].slice(8)==='01'&&r.per[1]===ciMonthEnd(r.per[0].slice(0,7));
    return `<tr><td>${esc(full?monthT(r.per[0].slice(0,7)):dateT(r.per[0],'short')+' → '+dateT(r.per[1],'short')+' '+r.per[1].slice(0,4))}</td><td class="cx">${esc(r.rates.map(v=>pctT(v/100,2)).join(' / '))}</td><td class="cx">${esc(ciM(r.avg,2))}</td><td>${esc(ciX(r.g,3))}</td><td>${r.b!=null?esc(ciM(r.b,2))+' / ':''}${esc(ciM(r.net,2))}</td><td class="${stc}">${esc(r.st==='ok'?t('ci.st.ok'):r.st==='gap'?(r.diff>0?'+':'−')+ciM(Math.abs(r.diff),2):r.st==='hist'?t('ci.st.hist'):t('ci.st.nohist'))}</td></tr>`}).join('');
  const gaps=C.rows.filter(r=>r.st==='gap'&&r.impl!=null).slice(-4).reverse().map(r=>`<li>${esc(t('ci.gapL',{m:monthT(r.per[0].slice(0,7)),p:ciM(r.ref,2),i:ciM(r.impl,2),v:ciM(r.avg,2)}))}${r.neg?' '+esc(t('ci.gapNeg',{n:r.neg})):''}</li>`).join('');
  const hl=C.rows.filter(r=>r.st==='hist');const histL=hl.length?`<li>${esc(t('ci.histL',{n:hl.length,a:monthT(hl[0].per[0].slice(0,7)),b:monthT(hl[hl.length-1].per[0].slice(0,7))}))}</li>`:'';
  const miss=C.miss.map(m=>`<li class="warn">${esc(t('ci.miss',{m:monthT(m.ym),v:ciM(m.cg,2)}))}</li>`).join('');
  const sumB=C.rows.filter(r=>r.gross).reduce((s,r)=>s+r.b,0),sumC=C.rows.filter(r=>r.gross).reduce((s,r)=>s+r.g,0);
  const vDet=`<details class="lvd"${open.v?' open':''} data-ci="v"><summary>${esc(t('ci.vT',{n:C.rows.length}))}</summary>
    <p class="note" style="margin:8px 0">${esc(t('ci.vP'))}</p>
    ${vr?`<div class="lvt civ"><table><thead><tr><th>${esc(t('ci.th.per'))}</th><th class="cx">${esc(t('ci.th.r'))}</th><th class="cx">${esc(t('ci.th.avg'))}</th><th>${esc(t('ci.th.calc'))}</th><th>${esc(t('ci.th.paid'))}</th><th>${esc(t('ci.th.st'))}</th></tr></thead><tbody>${vr}</tbody>
    <tfoot><tr><td><b>${esc(t('ci.tot'))}</b></td><td class="cx"></td><td class="cx"></td><td><b>${esc(ciX(sumC,3))}</b></td><td><b>${esc(ciM(sumB,2))} / ${esc(ciM(C.rows.reduce((s,r)=>s+r.net,0),2))}</b></td><td></td></tr></tfoot></table></div>`:`<p class="note">${esc(t('ci.noPay'))}</p>`}
    ${gaps||miss||histL?`<ul class="note" style="margin:10px 0 0;padding-left:18px">${miss}${gaps}${histL}</ul>`:''}
    <p class="note" style="margin:8px 0 0">${esc(t('ci.tol'))}</p></details>`;
  /* taux */
  const man=ciManual(a);
  const rDet=`<details class="lvd"${open.r?' open':''} data-ci="r"><summary>${esc(t('ci.rT'))}</summary>
    <p class="note" style="margin:8px 0">${esc(t('ci.rP',{n:C.segs}))}</p>
    <div class="hrow" style="gap:8px;flex-wrap:wrap;align-items:center"><label class="note" for="ci-rate-${a.id}">${esc(t('ci.rMan'))}</label>
    <input id="ci-rate-${a.id}" type="text" inputmode="decimal" data-f="ciRate" data-v="${a.id}" value="${man!=null?esc(String(man).replace('.',',')):''}" placeholder="${esc(String(C.rNow.r).replace('.',','))}" style="width:90px;min-height:34px"> <span class="note">%</span></div>
    <p class="note" style="margin:6px 0 0">${esc(t('ci.rManS'))}</p></details>`;
  return `<div class="card cint" style="margin:0 0 16px"><div class="hrow" style="justify-content:space-between;gap:6px 12px;flex-wrap:wrap"><div><div class="eyebrow">${esc(t('ci.t'))}</div>
    <b style="font-size:17px">${esc(t('ci.rate',{r:pctT(C.rNow.r/100,2)}))}</b> <span class="muted">· ${esc(ciSrcT(C.rNow.src))}</span></div></div>
    <p class="note" style="margin:6px 0 0">${esc(t('ci.sub'))}</p>${kp}${mDet}${vDet}${rDet}</div>`}
EXT.field.ciRate=(el,v)=>{const a=D().accounts.find(x=>x.id===el.dataset.v);if(!a)return;const s=String(v||'').trim().replace(',','.');a.dint=a.dint||{};
  if(s===''){delete a.dint.rate}else{const n=+s;if(!isFinite(n)||n<0||n>20)return;a.dint.rate=n}save();render()};
/* garder les volets ouverts d'un rendu à l'autre */
document.addEventListener('toggle',e=>{const el=e.target;if(!el||!el.dataset||!el.dataset.ci)return;S.ui.ciOpen=S.ui.ciOpen||{};S.ui.ciOpen[el.dataset.ci]=el.open},true);
{const _ap=EXT.V.acct;EXT.V.acct=function(){const h=_ap();const a=D().accounts.find(x=>x.id===S.ui.accId);const c=a&&ciOn(a)?ciCardHTML(a):'';return c?h.replace('<div class="pgmain">','<div class="pgmain">'+c):h}}
/* revenus passifs : projection exacte au lieu de la moyenne des 3 derniers mois */
EXT.passive.push((a,months,lines)=>{if(!ciOn(a))return;let C;try{C=ciCompute(a)}catch(e){return}if(!C||!(C.y12>0))return;
  for(let m=0;m<12;m++)months[m].int+=C.y12/12;lines.push({type:'int',name:t('pi.cashInt',{a:a.name}),acc:a,amount:C.y12,months:[1,2,3,4,5,6,7,8,9,10,11,12],yield:C.rNow.r,src:'cash'})});
/* alerte : versement du mois précédent absent ou différent du calcul */
{const _wi=watchItems;watchItems=function(){const L=_wi();try{D().accounts.filter(ciOn).forEach(a=>{const C=ciCompute(a);if(!C)return;const td=today();const pm=ymAdd(td.slice(0,7),-1);
  const m=C.miss.find(x=>x.ym===pm);if(m)L.push({lvl:'warn',ic:'coins',l:t('ci.wMiss',{a:a.name,m:monthT(pm)}),s:t('ci.wMissS',{v:ciM(m.cg,2)}),act:'acc',v:a.id,prio:5});
  const r=C.rows.find(x=>x.per[0].slice(0,7)===pm&&x.st==='gap');if(r&&Math.abs(r.diff)>=0.02)L.push({lvl:'info',ic:'coins',l:t('ci.wGap',{a:a.name,m:monthT(pm)}),s:t('ci.wGapS',{c:ciM(r.cg,2),p:ciM(r.ref,2)}),act:'acc',v:a.id,prio:3})});L.sort((x,y)=>y.prio-x.prio)}catch(e){}return L}}
