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
