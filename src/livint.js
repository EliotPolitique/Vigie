/* ================= V5.7 — livrets réglementés : remplissage du plafond et intérêts acquis =================
   Règle officielle (service-public.gouv.fr, fiche F2365) : intérêts calculés par quinzaine (du 1er au 15, du 16 à la fin du mois).
   – un versement fait du 1er au 15 rapporte à partir du 16 ; fait à partir du 16, à partir du 1er du mois suivant ;
   – un retrait fait du 1er au 15 cesse de rapporter dès le 1er du mois ; fait à partir du 16, dès le 16 ;
   – intérêts d'une quinzaine = solde rémunéré × taux annuel ÷ 24 ; ajoutés au capital le 31 décembre (arrondis au centime),
     puis productifs d'intérêts l'année suivante ; seuls les intérêts peuvent faire dépasser le plafond.
   Taux : historique officiel (changements au 1er février et au 1er août). */
const LIV_RATES={
  livretA:[['2023-02-01',3],['2025-02-01',2.4],['2025-08-01',1.7],['2026-02-01',1.5],['2026-08-01',1.7]],
  lep:[['2023-02-01',6.1],['2023-08-01',6],['2024-02-01',5],['2024-08-01',4],['2025-02-01',3.5],['2025-08-01',2.7],['2026-02-01',2.5]]};
LIV_RATES.ldds=LIV_RATES.livretA;
const LIV_CAP={livretA:22950,ldds:12000,lep:10000,livretJeune:1600};
const livQStart=d=>d.slice(0,8)+(+d.slice(8,10)<=15?'01':'16');
const livQNext=q=>q.slice(8,10)==='01'?q.slice(0,8)+'16':ymAdd(q.slice(0,7),1)+'-01';
const livQEnd=q=>q.slice(8,10)==='01'?q.slice(0,8)+'15':dAdd(livQNext(q),-1);
/* date à partir de laquelle un mouvement compte : versement → quinzaine suivante ; retrait → début de sa quinzaine */
const livValue=(d,amt)=>amt>0?livQNext(livQStart(d)):livQStart(d);
function livRate(a,q){const tab=LIV_RATES[a.type];const own=+a.rate;
  if(!tab||(a.type==='livretJeune')){return {r:own||ST().rates[(TYP[a.type]||{}).rate]||0,src:'own'}}
  let r=null;for(const [d,v] of tab)if(d<=q)r=v;return r==null?{r:own||tab[0][1],src:'own'}:{r,src:'off'}}
const livIntTx=x=>x.a>0&&/int[ée]r[êe]ts?|interets?|remun[ée]ration/i.test(x.l||'')&&/-(12-(2[0-9]|3[01])|01-0[1-9])$/.test(x.d);
function livCompute(a){
  const T=today();const txs=D().txs.filter(x=>x.acc===a.id&&isFinite(+x.a)&&Math.abs(+x.a)>0.004).sort((x,y)=>x.d.localeCompare(y.d));
  const bankInt=txs.filter(livIntTx);const mv=txs.filter(x=>!livIntTx(x));
  const bal=+accValue(a)||0;const start=a.opened||(mv[0]&&mv[0].d)||null;
  const moves=mv.map(x=>({d:x.d,a:+x.a,v:livValue(x.d,+x.a),l:x.l}));
  const net=sum(moves.map(m=>m.a));
  /* intérêts capitalisés calculés pour les années closes, pour comparer l'historique au solde */
  const run=(list)=>{if(!start)return null;const ev=list.slice().sort((x,y)=>x.v.localeCompare(y.v));
    const rows=[];const years={};let cap=0,q=livQStart(start>T?T:start);let i=0,base=0;let yr=q.slice(0,4),acc=0;let cur=null;
    while(q<=T){const qe=livQEnd(q);if(qe>=T)break;/* seules les quinzaines terminées comptent */
      while(i<ev.length&&ev[i].v<=q){base+=ev[i].a;i++}
      if(q.slice(0,4)!==yr){years[yr]=Math.round(acc*100)/100;cap+=years[yr];yr=q.slice(0,4);acc=0}
      const B=Math.max(0,base+cap);const {r,src}=livRate(a,q);const it=B*r/100/24;acc+=it;
      if(cur&&cur.B===B&&cur.r===r&&cur.y===yr){cur.n++;cur.to=qe;cur.i+=it}else{cur={from:q,to:qe,B,r,src,n:1,i:it,y:yr};rows.push(cur)}
      q=livQNext(q)}
    if(yr<T.slice(0,4)){years[yr]=Math.round(acc*100)/100;cap+=years[yr];acc=0;yr=T.slice(0,4)}
    return {rows,years,cap,cur:acc,yr,next:q}};
  let R=run(moves);let gap=0;
  if(R){const expect=net+R.cap;gap=Math.round((bal-expect)*100)/100;
    /* l'historique ne retombe pas sur le solde : l'écart est porté à la date du dernier mouvement connu (ou de l'ouverture) */
    if(Math.abs(gap)>=0.5){const d=(moves.length?moves[moves.length-1].d:start);moves.push({d,a:gap,v:livValue(d,gap),l:t('lv.gapL'),gap:true});R=run(moves)}}
  const capInt=R?R.cap:0;const paid=Math.max(0,bal-capInt);const cap=LIV_CAP[a.type]||(TYP[a.type]||{}).cap||0;
  return {bal,start,moves,R,gap,capInt,cur:R?R.cur:0,total:R?Math.round((R.cap+R.cur)*100)/100:0,paid,cap,fill:cap?paid/cap:null,room:cap?Math.max(0,cap-paid):null,bankInt,noHist:!mv.length}}
function lvSg(v){return (v>0.004?'+':v<-0.004?'−':'')+moneyT(Math.abs(v),2)}
function livCardHTML(a){const ty=TYP[a.type]||{};const C=livCompute(a);const rNow=livRate(a,today()).r;const m2=v=>moneyT(v,2);
  const pc=C.fill!=null?clamp(C.fill,0,1):0;
  const bar=C.cap?`<div class="bar lvbar" style="margin:10px 0 6px" role="img" aria-label="${esc(t('lv.fill',{p:pctT(pc,pc<0.1?2:1)}))}"><i style="width:${(pc*100).toFixed(2)}%"></i></div>
    <div class="hrow" style="justify-content:space-between;gap:6px 12px;flex-wrap:wrap"><span><b>${esc(t('lv.fill',{p:pctT(pc,pc<0.1?2:1)}))}</b> <span class="muted">· ${esc(t('lv.paid',{v:moneyT(C.paid,0),c:moneyT(C.cap,0)}))}</span></span><span class="muted">${C.room>0?esc(t('lv.room',{v:moneyT(C.room,2)})):esc(t('lv.full'))}</span></div>`:'';
  let intB='';
  if(!C.start){intB=`<p class="note" style="margin:8px 0 0">${esc(t('lv.noOpen'))}</p>`}
  else{const R=C.R;const y=R.yr;
    const first=C.moves.filter(m=>m.a>0&&!m.gap).slice(-1)[0];
    const head=`<div class="lvint"><div><span class="muted">${esc(t('lv.acc',{d:dateT(C.start)}))}</span><b>${esc(m2(C.total))}</b></div>
      <div class="lvsub"><span>${esc(t('lv.capd',{v:m2(C.capInt)}))}</span><span>${esc(t('lv.courus',{y,v:m2(C.cur)}))}</span></div></div>`;
    const tip=first&&first.v>today()?`<p class="note" style="margin:6px 0 0">${esc(t('lv.starts',{v:moneyT(first.a,2),d:dateT(first.d),s:dateT(first.v)}))}</p>`:'';
    const rows=R.rows.filter(r=>r.B>0).map(r=>`<tr><td>${esc(dateT(r.from,'short'))} → ${esc(dateT(r.to,'short'))} ${r.from.slice(0,4)}</td><td>${esc(m2(r.B))}</td><td>${esc(pctT(r.r/100,2))}${r.src==='own'?'*':''}</td><td>${r.n}</td><td>${esc(moneyT(r.i,4))}</td></tr>`).join('');
    const yrs=Object.entries(R.years).filter(([k,v])=>v>0).map(([k,v])=>{const b=C.bankInt.filter(x=>(x.d.slice(5,7)==='12'?x.d.slice(0,4):String(+x.d.slice(0,4)-1))===k);const bv=sum(b.map(x=>+x.a));
      return `<li>${esc(t('lv.yearCap',{y:k,v:m2(v)}))}${b.length?' · '+esc(t(Math.abs(bv-v)<=0.02?'lv.bankOk':'lv.bankDiff',{v:m2(bv)})):''}</li>`}).join('');
    const mvs=C.moves.map(m=>`<li>${m.gap?`<span class="warn">${esc(t('lv.gapRow',{v:lvSg(m.a),d:dateT(m.d)}))}</span>`:esc(t(m.a>0?'lv.dep':'lv.wd',{v:moneyT(Math.abs(m.a),2),d:dateT(m.d),s:dateT(m.v)}))}</li>`).join('');
    intB=head+tip+(C.gap&&Math.abs(C.gap)>=0.5?`<p class="callout" style="margin:8px 0 0">${esc(t('lv.gap',{v:lvSg(C.gap)}))}</p>`:'')+(C.noHist?`<p class="note" style="margin:6px 0 0">${esc(t('lv.noHist'))}</p>`:'')+
      `<details class="lvd"><summary>${esc(t('lv.how'))}</summary>
        <ol class="notes" style="margin-top:8px"><li>${esc(t('lv.r1'))}</li><li>${esc(t('lv.r2'))}</li><li>${esc(t('lv.r3'))}</li><li>${esc(t('lv.r4'))}</li></ol>
        ${mvs?`<p class="lab" style="margin:12px 0 4px">${esc(t('lv.mvT'))}</p><ul class="notes" style="margin:0">${mvs}</ul>`:''}
        ${rows?`<p class="lab" style="margin:12px 0 4px">${esc(t('lv.tabT'))}</p><div class="tw" style="box-shadow:none"><table class="lvt"><thead><tr><th>${esc(t('lv.th1'))}</th><th>${esc(t('lv.th2'))}</th><th>${esc(t('lv.th3'))}</th><th>${esc(t('lv.th4'))}</th><th>${esc(t('lv.th5'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`:`<p class="note">${esc(t('lv.noQ'))}</p>`}
        ${yrs?`<ul class="notes">${yrs}</ul>`:''}
        ${R.rows.some(r=>r.src==='own')?`<p class="note">${esc(t('lv.ownRate'))}</p>`:''}
        <p class="note" style="margin-top:8px">${esc(t('lv.inProg',{d:dateT(livQEnd(R.next))}))}</p></details>`}
  return `<div class="envacc"><div class="hrow" style="justify-content:space-between"><b>${esc(a.name)}</b><span class="muted">${esc(pctT(rNow/100,2))}</span></div>${bar}${intB}</div>`}
{const _er=envRules;envRules=function(k,accs){const h=_er(k,accs);if(k!=='livrets'||!h)return h;try{
  const i=h.indexOf('<div class="envacc">'),j=h.indexOf('<ul class="rules">');if(i<0||j<0)return h;
  return h.slice(0,i)+accs.map(livCardHTML).join('')+h.slice(j)}catch(e){return h}}}
