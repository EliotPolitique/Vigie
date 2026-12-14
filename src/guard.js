/* ================= V5.7.2 — garde-fous de cohérence =================
   1. Solde Finary aberrant : un saut brutal (≥ 1 000 € et plus de 3 fois l'ancien solde) n'est pas appliqué d'office ;
      l'ancien solde est gardé et Vigie te demande d'accepter ou d'ignorer la valeur annoncée.
   2. Positions tenues par l'historique : quand un compte n'a pas d'autre source (ni Finary ni feuille) et que ses lignes
      viennent de son journal, les lignes sont réalignées sur le journal (une ligne entièrement vendue disparaît). */
function finBalApply(a,nv,force){
  const prev=+a.balance||0;const d=Math.abs(nv-prev);
  const sus=!force&&!!a.balAt&&d>=1000&&d>3*Math.max(Math.abs(prev),100);
  if(sus){
    if(a.fjumpOk!=null&&Math.abs(a.fjumpOk-nv)<0.005){delete a.fjump;a.balance=nv;return true}
    if(a.fjumpIgn!=null&&Math.abs(a.fjumpIgn-nv)<0.005){delete a.fjump;return false}
    if(!a.fjump||Math.abs(a.fjump.v-nv)>=0.005){a.fjump={v:nv,prev,at:new Date().toISOString()};try{pushNotif('alert',t('fj.w',{a:a.name,v:moneyT(nv,2)}),t('fj.ws',{p:moneyT(prev,2)}),'acc',a.id)}catch(e){}}
    return false}
  delete a.fjump;delete a.fjumpIgn;if(a.fjumpOk!=null&&Math.abs(a.fjumpOk-nv)>=0.005)delete a.fjumpOk;a.balance=nv;return true}
EXT.A.fjOk=v=>{const a=D().accounts.find(x=>x.id===v);if(!a||!a.fjump)return;if(S.ui.confirm!=='fjok'+v){S.ui.confirm='fjok'+v;render();return}S.ui.confirm=null;
  a.fjumpOk=a.fjump.v;a.balance=a.fjump.v;a.balAt=today();delete a.fjump;delete a.fjumpIgn;save();if(typeof recordSnapshot==='function')try{recordSnapshot()}catch(e){}render();toast(t('fj.okD'))};
EXT.A.fjIgn=v=>{const a=D().accounts.find(x=>x.id===v);if(!a||!a.fjump)return;a.fjumpIgn=a.fjump.v;delete a.fjump;save();render();toast(t('fj.ignD'))};
function fjBand(a){if(!a||!a.fjump)return '';const J=a.fjump;
  return `<div class="callout" style="margin:0 0 14px"><b>${esc(t('fj.t'))}</b><p style="margin:6px 0 10px">${esc(t('fj.p',{a:a.name,v:moneyT(J.v,2),p:moneyT(J.prev,2),d:dateT(J.at.slice(0,10))}))}</p>
  <div class="hrow" style="gap:8px;flex-wrap:wrap"><button class="btn ghost sm" data-a="fjIgn" data-v="${a.id}">${esc(t('fj.ign',{p:moneyT(J.prev,2)}))}</button><button class="btn sm${S.ui.confirm==='fjok'+a.id?' danger':''}" data-a="fjOk" data-v="${a.id}">${esc(S.ui.confirm==='fjok'+a.id?t('fj.okC'):t('fj.ok',{v:moneyT(J.v,2)}))}</button></div></div>`}
{const _ap=EXT.V.acct;EXT.V.acct=function(){const h=_ap();const a=D().accounts.find(x=>x.id===S.ui.accId);const b=fjBand(a);return b?h.replace('<div class="pgmain">','<div class="pgmain">'+b):h}}
{const _wi=watchItems;watchItems=function(){const L=_wi();try{D().accounts.filter(a=>a.fjump).forEach(a=>L.push({lvl:'bad',ic:'alert',l:t('fj.w',{a:a.name,v:moneyT(a.fjump.v,2)}),s:t('fj.ws',{p:moneyT(a.fjump.prev,2)}),act:'acc',v:a.id,prio:10}));L.sort((x,y)=>y.prio-x.prio)}catch(e){}return L}}

/* ---------- 2. positions réalignées sur l'historique ---------- */
function opsDriven(a){const ty=TYP[a.type]||{};if(!ty.h||a.fid||a.src==='gsheet'||a.gsPause||isClosed(a))return false;
  const hs=(a.holdings||[]).filter(h=>h.kind!=='fe');return hs.length>0&&hs.every(h=>h.src==='ops')&&iopsOf(a.id).length>0}
function opsSyncHoldings(){let n=0;const L=[];
  D().accounts.forEach(a=>{if(!opsDriven(a))return;const before=a.holdings.map(h=>h.name+':'+h.qty).join('|');const k=recalcHoldings(a,{rm:true,cash:false});
    if(k&&before!==a.holdings.map(h=>h.name+':'+h.qty).join('|')){n+=k;L.push(a.name)}});
  if(n){(ST().opsFix=ST().opsFix||[]).unshift({at:new Date().toISOString(),acc:L});ST().opsFix=ST().opsFix.slice(0,10)}
  return n}
EXT.boot.push(d=>{setTimeout(()=>{if(S.data!==d||S.demo)return;try{if(opsSyncHoldings()){save();if(S.phase==='app'&&!S.ui.ovl)render()}}catch(e){console.error(e)}},5000)});
{const _tr=w6TrApply;w6TrApply=function(L){const r=_tr(L);try{opsSyncHoldings()}catch(e){}return r}}
{const _ti=doTimport;doTimport=function(){const r=_ti.apply(this,arguments);try{if(opsSyncHoldings()){save();render()}}catch(e){}return r}}

/* ---------- 3. solde qui avance avec les opérations quand plus rien ne le met à jour ----------
   Un compte de liquidités ou d'épargne dont le solde n'est plus rafraîchi (pas de Finary actif, pas de feuille) gardait
   son dernier solde connu ; les opérations importées ou saisies ensuite ne le faisaient pas bouger.
   Désormais : solde = dernier solde connu + opérations datées après ce solde (hors écarts de rapprochement et estimations). */
function balStale(a){const ty=TYP[a.type]||{};if(ty.h||!['cash','savings'].includes(ty.cls)||isClosed(a)||a.src==='gsheet'||!a.balAt)return false;
  if(a.fid){if(!(FIN.live instanceof Set)||FIN.live.has(a.fid))return false}
  return true}
function balCalc(a){const td=today();const all=D().txs.filter(x=>x.acc===a.id&&x.d<=td);
  const L=all.filter(x=>x.d>a.balAt&&!x.adj&&!x.est);const s=L.reduce((t,x)=>t+(+x.a||0),0);
  const R=r2((+a.balance||0)+s),H=r2(all.reduce((t,x)=>t+(+x.a||0),0));const last=L.reduce((m,x)=>x.d>m?x.d:m,a.balAt);
  return {L,s:r2(s),R,H,last,n:all.length}}
/* deux calculs indépendants : (1) dernier solde connu + opérations postérieures ; (2) somme de tout l'historique du compte.
   S'ils concordent, le solde est mis à jour seul ; sinon Vigie te demande (sauf si le solde actuel concorde déjà avec l'historique). */
function balRoll(){let n=0;
  D().accounts.forEach(a=>{if(!balStale(a)){delete a.balAsk;return}const C=balCalc(a);
    if(!C.L.length){delete a.balAsk;return}
    if(Math.abs(C.R-C.H)<0.01){if(Math.abs(C.R-(+a.balance||0))>=0.005){a.balance=C.R;a.balRoll={at:today(),n:C.L.length,v:C.s}}a.balAt=C.last;delete a.balAsk;n++;return}
    if(Math.abs((+a.balance||0)-C.H)<0.01){delete a.balAsk;return}
    const sig=a.balAt+'|'+C.s;if(a.balIgn===sig){delete a.balAsk;return}
    const ask={R:C.R,H:C.H,n:C.L.length,s:C.s,from:a.balAt,sig};if(JSON.stringify(a.balAsk)!==JSON.stringify(ask)){a.balAsk=ask;n++}});
  return n}
EXT.A.balR=v=>{const a=D().accounts.find(x=>x.id===v);if(!a||!a.balAsk)return;const C=balCalc(a);a.balance=C.R;a.balAt=C.last;delete a.balAsk;save();render();toast(t('br2.done',{v:moneyT(C.R,2)}))};
EXT.A.balH=v=>{const a=D().accounts.find(x=>x.id===v);if(!a||!a.balAsk)return;const C=balCalc(a);a.balance=C.H;a.balAt=C.last>a.balAt?C.last:a.balAt;delete a.balAsk;save();render();toast(t('br2.done',{v:moneyT(C.H,2)}))};
EXT.A.balIgn=v=>{const a=D().accounts.find(x=>x.id===v);if(!a||!a.balAsk)return;a.balIgn=a.balAsk.sig;delete a.balAsk;save();render()};
function balBand(a){if(!a||!a.balAsk)return '';const B=a.balAsk;
  return `<div class="callout" style="margin:0 0 14px"><b>${esc(t('br2.t'))}</b><p style="margin:6px 0 10px">${esc(t('br2.p',{d:dateT(B.from),v:moneyT(+a.balance||0,2),n:B.n,s:(B.s>=0?'+':'−')+moneyT(Math.abs(B.s),2),r:moneyT(B.R,2),h:moneyT(B.H,2)}))}</p>
  <div class="hrow" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-a="balR" data-v="${a.id}">${esc(t('br2.r',{v:moneyT(B.R,2)}))}</button><button class="btn sm" data-a="balH" data-v="${a.id}">${esc(t('br2.h',{v:moneyT(B.H,2)}))}</button><button class="btn ghost sm" data-a="balIgn" data-v="${a.id}">${esc(t('br2.ign',{v:moneyT(+a.balance||0,2)}))}</button></div></div>`}
{const _ap=EXT.V.acct;EXT.V.acct=function(){const h=_ap();const a=D().accounts.find(x=>x.id===S.ui.accId);const b=balBand(a);return b?h.replace('<div class="pgmain">','<div class="pgmain">'+b):h}}
{const _wi=watchItems;watchItems=function(){const L=_wi();try{D().accounts.filter(a=>a.balAsk).forEach(a=>L.push({lvl:'warn',ic:'alert',l:t('br2.w',{a:a.name}),s:t('br2.ws',{r:moneyT(a.balAsk.R,2),h:moneyT(a.balAsk.H,2)}),act:'acc',v:a.id,prio:7}));L.sort((x,y)=>y.prio-x.prio)}catch(e){}return L}}
function balRollTick(){if(!S.data||S.demo||S.phase!=='app')return;try{if(balRoll()){save();if(!S.ui.ovl)render()}}catch(e){console.error(e)}}
EXT.boot.push(d=>{setTimeout(balRollTick,6000);if(!window.__balRollIv)window.__balRollIv=setInterval(balRollTick,30000)});

/* ---------- 4. comptes « historique archivé » créés par Finary ----------
   Finary a ajouté le 13/12/2026 des dizaines de comptes « Compte historique archivé JJ.MM.AAAA » remplis de « Position supprimée » :
   ce sont des vestiges de comptes fermés, pas de l'argent. Vigie ne les importe plus (finary.js) et retire ceux déjà créés,
   en corrigeant les jours d'historique qu'ils ont gonflés. Une copie est gardée dans ST().finArch pour pouvoir annuler. */
function finIsArch(n){return /^\s*compte\s+historique\s+archiv/i.test(String(n||''))}
function finArchPurge(){const L=D().accounts.filter(a=>finIsArch(a.name)&&(a.fid||(a.holdings||[]).every(h=>/^position supprim/i.test(h.name||''))));if(!L.length)return 0;
  const ids=new Set(L.map(a=>a.id));if(D().txs.some(x=>ids.has(x.acc))||(D().iops||[]).some(x=>ids.has(x.acc)))return 0;
  const F=ST().finary||{};F.map=F.map||{};const byCls={};let tot=0;let from='9999';
  L.forEach(a=>{const v=accValue(a)||0;const c=accCls(a);byCls[c]=(byCls[c]||0)+v;tot+=v;if(a.fid)F.map[a.fid]='__skip';const d0=(a.createdAt||a.fsync||today()).slice(0,10);if(d0<from)from=d0});
  const bk=ST().finArch=ST().finArch||[];bk.unshift({at:new Date().toISOString(),n:L.length,v:r2(tot),from,acc:L});ST().finArch=bk.slice(0,1);
  D().accounts=D().accounts.filter(a=>!ids.has(a.id));
  /* historique : retirer la valeur fantôme des jours où ces comptes existaient */
  (D().history||[]).forEach(h=>{if(h.d<from)return;h.nw=r2((h.nw||0)-tot);h.g=r2((h.g||0)-tot);for(const c in byCls){if(h[c]!=null)h[c]=r2(h[c]-byCls[c])}});
  return L.length}
EXT.A.finArchUndo=()=>{const b=(ST().finArch||[])[0];if(!b)return;const F=ST().finary||{};b.acc.forEach(a=>{if(!D().accounts.some(x=>x.id===a.id))D().accounts.push(a);if(a.fid&&F.map)F.map[a.fid]=a.id});ST().finArchKeep=true;ST().finArch.shift();save();render()};
EXT.boot.push(d=>{setTimeout(()=>{if(S.data!==d||S.demo||ST().finArchKeep)return;try{const n=finArchPurge();if(n){save();try{pushNotif('info',t('fa.done',{n,v:moneyT((ST().finArch[0]||{}).v||0,0)}),t('fa.doneS'),'go','sources')}catch(e){}if(S.phase==='app'&&!S.ui.ovl)render()}}catch(e){console.error(e)}},4000)});
{const _sv=EXT.V.sources;EXT.V.sources=function(){const h=_sv();const b=(ST().finArch||[])[0];if(!b)return h;
  return `<div class="callout" style="margin:0 0 14px"><b>${esc(t('fa.t'))}</b><p style="margin:6px 0 10px">${esc(t('fa.p',{n:b.n,v:moneyT(b.v,0),d:dateT(b.at.slice(0,10))}))}</p><button class="btn ghost sm" data-a="finArchUndo">${esc(t('fa.undo'))}</button></div>`+h}}
