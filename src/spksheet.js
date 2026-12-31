/* ================= V5.9 — Ta feuille « Journal Spiko » comme seconde source du compte Spiko =================
   La feuille est lue comme les autres (export .xlsx par le connecteur Google Drive) : onglets Comptes, Journal et Suivi.
   Deux modes :
   - « contrôle » (par défaut) : Finary reste la source du solde ; la feuille le vérifie à chaque lecture.
       · solde Finary ≈ valeur de la feuille et un dépôt « En cours » → Vigie ajoute l'argent en transit (sinon il disparaît de ton patrimoine) ;
       · solde Finary ≈ valeur + en cours → concordant (et si un dépôt est encore « En cours », Vigie te propose de le passer à « Réglé ») ;
       · sinon → écart signalé, Finary garde la main, rien n'est écrasé ;
       · Finary muet depuis plus de 5 jours, en erreur ou absent → la feuille prend le relais.
   - « la feuille fait foi » : le solde vient de la feuille, le compte est détaché de Finary (comme tes autres feuilles).
   Les opérations du Journal deviennent des mouvements du compte (sans doublon) ; les virements entre deux comptes Spiko
   rattachés au même compte Vigie s'annulent et ne sont pas importés. */
/* V5.9.8 — « 08cd748b-608b-… » (identifiant de l'ordre) et « 08CD748 » (référence de virement) désignent la même opération */
const spkRef=v=>{const x=String(v??'').trim();return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(x)?x.slice(0,7).toUpperCase():x.toUpperCase()};
const SPK_FLOW={depot:1,retrait:-1,virementinternesortant:-1,virementinterneentrant:1,echangedefonds:0,interets:0};
function spkEaster(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=(h+l-7*m+114)%31+1;return y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0')}
function spkBiz(d){const w=new Date(d+'T12:00:00Z').getUTCDay();if(w===0||w===6)return false;const y=+d.slice(0,4),md=d.slice(5),E=spkEaster(y);return !['01-01','05-01','12-25','12-26'].includes(md)&&d!==dAdd(E,-2)&&d!==dAdd(E,1)}
function spkAddBiz(d,n){let x=d;while(n>0){x=dAdd(x,1);if(spkBiz(x))n--}return x}
/* V5.9.1 — délais de traitement Spiko (centre d'aide Spiko, « Effectuer un dépôt par virement bancaire », lu le 15/12/2026) :
   un virement reçu avant l'heure limite est pris en compte le jour ouvré même (sinon le suivant, et il reste « En cours »),
   puis validé avant l'heure indiquée. Virement SEPA standard : 0 à 2 jours ouvrés avant réception. Jours ouvrés : calendrier TARGET. */
/* V5.9.5 — « Spiko Euro » (parts eurSAFO, fonds Spiko Amundi Overnight Swap) = produit Spiko Smart Cash, confirmé par la fiche produit
   Spiko (capture d'Eliot du 15/12/2026) : déposé avant 15 h un jour ouvré → validé le jour même avant 19 h, rapporte dès le jour ouvré suivant. */
const SPK_CUT=[{re:/smart ?cash|spiko euro|safo|overnight swap/,cut:'15 h',val:'19 h',d:0,e:1,l:'Spiko Smart Cash'},{re:/cash ?(and |et |& ?)?carry/,cut:'11 h',val:'19 h',d:1,l:'Spiko Cash & Carry'},{re:/dollar|usd|pound|gbp|sterling/,cut:'11 h 30',val:'19 h',d:0,l:'Spiko bons du Trésor Dollar / Pound'},{re:/bons du tresor|t ?bills|tresor euro/,cut:'11 h 30',val:'14 h',d:0,l:'Spiko bons du Trésor Euro'},{re:/./,cut:'15 h',val:'19 h',d:0,e:1,l:'Spiko Smart Cash'}];

/* V5.10 — Plum (Plum Interest, fonds BlackRock ICS Euro Government Liquidity) : même mécanique que Spiko (valeur de la part qui monte
   chaque jour ouvré). Plum ne publie pas d'heure limite : aucune heure n'est promise, un dépôt encore « En cours » après 3 jours ouvrés est signalé. */
const PLM_CUT=[{re:/./,cut:null,val:null,d:2,l:'Plum Interest'}];
const FSM_REG={};
/* ================= module « feuille de fonds monétaire » : un exemplaire par fournisseur (Spiko, Plum) ================= */
function fsmMake(PV){
const spkCut=f=>PV.cut.find(x=>x.re.test(norm(f||'euro')))||PV.cut[PV.cut.length-1];
async function spkParse(B){
  const C=await xlSheet(B,k=>k==='comptes'),J=await xlSheet(B,k=>k==='journal'),V=await xlSheet(B,k=>k==='suivi');
  if(!C&&!J&&!V)return null;const acc={},ops=[],sv={},navs=[],hist={};let rt=null;
  const A=n=>{const k=gsyK(n);return acc[k]=acc[k]||{k,n,st:'',inv:NaN,pend:NaN,val:NaN,int:NaN,d:null}};
  if(C){const H=gsyHdr(C.rows,['nom','statut']);if(H){const c=k=>H.m[k];
    for(let i=H.i+1;i<C.rows.length;i++){const r=C.rows[i]||[];const n=String(r[c('nom')]??'').trim();if(!n)continue;const x=A(n);
      x.st=gsyK(r[c('statut')]||'');x.inv=xNum(r[c('netinvesti')]);x.pend=xNum(r[c('encours')]);x.val=xNum(r[c('valeuractuelle')]);x.int=xNum(r[c('interetscumules')]);x.net=xNum(r[c('interetsnetsestimes')]);x.type=String(r[c('type')]??'').trim();x.parent=String(r[c('compteparent')]??'').trim();x.d=xDate(r[c('datedelavaleur')]);x.op=xDate(r[c('datedouverture')]);
      /* V5.10 — Plum : intérêts nets de ses frais de service (colonnes V et U de l'onglet Comptes) */
      const fk=Object.keys(H.m).find(k=>/^fraisplumestimes/.test(k)),nk=Object.keys(H.m).find(k=>/^interetsnetsdefrais/.test(k));
      if(fk)x.fee=xNum(r[H.m[fk]]);if(nk){const v=xNum(r[H.m[nk]]);if(isFinite(v)){x.intG=x.int;x.int=v}}}}}
  if(J){const H=gsyHdr(J.rows,['date','compte','typedoperation','montant']);if(H){const c=k=>H.m[k];const rk=Object.keys(H.m).find(k=>/^reference/.test(k));
    for(let i=H.i+1;i<J.rows.length;i++){const r=J.rows[i]||[];const d=xDate(r[c('date')]);const n=String(r[c('compte')]??'').trim();const ty=gsyK(r[c('typedoperation')]||'');const a=Math.abs(xNum(r[c('montant')]));
      if(!d||!n||!ty||!isFinite(a)||!(ty in SPK_FLOW))continue;const st=gsyK(r[c('statut')]||'');if(/^annul|^rejet|^echou/.test(st))continue;
      let q=xNum(r[c('partsretenues')]);if(!isFinite(q))q=xNum(r[c('nbdeparts')]);
      ops.push({d,n,k:gsyK(n),ty,a,q:isFinite(q)?Math.abs(q):NaN,fund:String(r[c('fonds')]??'').trim(),f:SPK_FLOW[ty]*a,st:/^regl/.test(st)?'ok':'pend',ref:spkRef(rk?r[H.m[rk]]:''),i})}}}
  if(V){const H=gsyHdr(V.rows,['date','compte','valeur']);if(H){const c=k=>H.m[k];const tc=Object.keys(H.m).find(k=>/^(taux|rendement)/.test(k));
    for(let i=H.i+1;i<V.rows.length;i++){const r=V.rows[i]||[];const d=xDate(r[c('date')]);const n=String(r[c('compte')]??'').trim();const v=xNum(r[c('valeur')]);const nv=xNum(r[c('valeurliquidative')]);if(d&&isFinite(nv)&&nv>0)navs.push({d,nav:nv});const tx=tc?xNum(r[H.m[tc]]):NaN;if(d&&isFinite(tx)&&tx!==0&&(!rt||rt.d<=d))rt={d,v:Math.abs(tx)<0.5?tx*100:tx};if(!d||!n||!isFinite(v))continue;
      const k=gsyK(n);const ci=xNum(r[c('interetscumules')]);if(isFinite(ci))(hist[k]=hist[k]||{})[d]=ci;if(!sv[k]||sv[k].d<=d)sv[k]={d,n,v,q:xNum(r[c('nbdeparts')]),nav:xNum(r[c('valeurliquidative')]),int:xNum(r[c('interetscumules')])}}}}
  /* V5.10 — onglet « Cours Yahoo » : valeurs liquidatives publiées (Yahoo Finance, sinon Boursorama), jour par jour */
  const pub=[];try{const Y=await xlSheet(B,k=>/^cours/.test(k));if(Y){const H=gsyHdr(Y.rows,['date','valeurliquidative']);if(H)for(let i=H.i+1;i<Y.rows.length;i++){const r=Y.rows[i]||[];const d=xDate(r[H.m.date]);const nv=xNum(r[H.m.valeurliquidative]);if(d&&isFinite(nv)&&nv>0)pub.push({d,nav:nv})}}}catch(e){}
  pub.sort((x,y)=>x.d.localeCompare(y.d));
  /* frais de service hors valeur liquidative (Plum) : taux annuel lu dans Paramètres */
  let fee=0,shown=NaN;if(PV.fee){try{const Pm=await xlSheet(B,k=>k==='parametres');const H=Pm&&gsyHdr(Pm.rows,['hypothese','valeur']);if(H)for(let i=H.i+1;i<Pm.rows.length;i++){const r=Pm.rows[i]||[];const hk=gsyK(r[H.m.hypothese]||'');const v=xNum(r[H.m.valeur]);if(!isFinite(v))continue;if(/^fraisdeservice/.test(hk))fee=Math.abs(v)>0.5?v/100:v;else if(/^tauxnetaffiche/.test(hk))shown=Math.abs(v)<0.5?v*100:v}}catch(e){}}
  /* si l'onglet Comptes n'a pas ses colonnes calculées, on les refait à partir du Suivi et du Journal */
  Object.values(sv).forEach(s=>{const x=A(s.n);if(!isFinite(x.val)){x.val=s.v;x.d=s.d}if(!isFinite(x.int)&&isFinite(s.int))x.int=s.int;x.nav=s.nav;x.q=s.q;x.sd=s.d});
  ops.forEach(o=>{const x=A(o.n);x._p=(x._p||0)+(o.st==='pend'?o.f:0);x._i=(x._i||0)+(o.st==='ok'?o.f:0)});
  /* V5.10 — après le dernier relevé du Suivi, la série des intérêts continue avec les valeurs publiées :
     parts réglées à cette date × valeur liquidative − net investi à cette date (moins les frais de service estimés, pour Plum) */
  const feeAt=(k,d)=>fee?fee/365*sum(ops.filter(o=>o.k===k&&o.st==='ok'&&o.d<=d).map(o=>o.f*daysBetween(o.d,d))):0;
  Object.values(acc).forEach(x=>{const mine=ops.filter(o=>o.k===x.k&&o.st==='ok');if(!mine.length||!pub.length)return;const H=hist[x.k]=hist[x.k]||{};
    const last=Object.keys(H).sort().pop()||'';const first=mine.map(o=>o.d).sort()[0];let lp=null;
    pub.forEach(p=>{if(p.d<first||p.d<=last)return;let q=0,inv=0,ok=true;mine.forEach(o=>{if(o.d>p.d)return;inv+=o.f;if(o.f!==0){if(!isFinite(o.q)){ok=false;return}q+=Math.sign(o.f)*o.q}else if(isFinite(o.q))q-=o.q});
      if(!ok)return;H[p.d]=+(q*p.nav-inv-feeAt(x.k,p.d)).toFixed(6);lp={d:p.d,nav:p.nav,q}});
    if(lp){if(!x.nav||!x.sd||lp.d>x.sd){x.nav=lp.nav;x.q=lp.q}}});
  /* Plum : les relevés du Suivi donnent la hausse de la valeur ; on retire aussi les frais de service estimés à chaque date */
  if(fee&&V)Object.values(sv).forEach(s=>{const H=hist[s.n?gsyK(s.n):''];if(!H)return;Object.keys(H).forEach(d=>{if(d<=s.d&&isFinite(H[d]))H[d]=+(H[d]-feeAt(gsyK(s.n),d)).toFixed(6)})});
  pub.forEach(p=>navs.push(p));
  if(!rt&&isFinite(shown)&&shown!==0)rt={d:(pub[pub.length-1]||{}).d||today(),v:shown,src:'param'};
  Object.values(acc).forEach(x=>{if(!isFinite(x.pend))x.pend=x._p||0;if(!isFinite(x.inv))x.inv=x._i||0;if(!isFinite(x.val))x.val=0;x.tot=r2((x.val||0)+(x.pend||0));x.arch=/^archiv|^clos|^ferm/.test(x.st)});
  return {acc:Object.values(acc),ops,rt,navs,hist,fee}}
GSY_PARSE[PV.k]=spkParse;
/* au plus tard : reçu après l'heure limite → pris en compte le jour ouvré suivant ; en retard au-delà de 2 jours ouvrés de plus (virement SEPA standard) */
function spkDue(o){const C=spkCut(o.fund);const due=spkAddBiz(o.d,1+C.d);const late=spkAddBiz(due,2);const now=new Date();const hm=now.getHours()*60+now.getMinutes();const vm=!C.val?1441:C.val==='14 h'?840:1140;const td=today();
  return {C,due,late,st:td>late||(td===late&&hm>=vm)?'late':td>due||(td===due&&hm>=vm)?'over':'wait'}}
function spkDueT(o){const D=spkDue(o);return t(PV.k+'.due.'+D.st,{a:moneyT(o.a,2),d:dateT(o.d,'short'),v:dateT(D.due,'short'),h:D.C.val,c:D.C.cut})+(D.C.e&&D.st!=='late'?' '+t(PV.k+'.earn',{d:dateT(spkAddBiz(D.due,D.C.e),'short')}).replace(/\.\.$/,'.'):'')}

function spkMode(){return gsyCfg()[PV.k+'Mode']==='sheet'?'sheet':'check'}
function spkAccFor(x,R){const g=gsyCfg();const mk=PV.k+':'+x.k;const id=g.map[mk];let a=id&&D().accounts.find(y=>y.id===id);if(a)return a;
  const L=D().accounts.filter(y=>PV.is(y)&&y.include!==false&&!(typeof isClosed==='function'&&isClosed(y)));
  a=L.find(y=>gsyK(y.name).includes(x.k))||null;
  if(!a&&(/principal/.test(x.k)||R.acc.filter(z=>!z.arch).length===1))a=L.find(y=>accCls(y)!=='invest')||L[0]||null;
  if(a&&!Object.entries(g.map).some(([k,v])=>k!==mk&&k.startsWith(PV.k+':')&&v===a.id&&!/principal/.test(x.k)))g.map[mk]=a.id;else a=null;return a}
/* tolérance : 1 € ou 0,5 %, plus les intérêts courus depuis la date de la valeur de la feuille */
function spkTol(a,Sv,S,d){const days=d?Math.max(0,daysBetween(d,today())):0;const rate=(+a.rate||3)/100;return Math.max(1,0.005*Math.abs(S))+Math.abs(Sv)*rate*days/365}
function spkJudge(a,fv,C){const tol=spkTol(a,C.Sv,C.S,C.d);
  if(C.Sp>0.004&&Math.abs(fv-C.Sv)<=tol)return {st:'pend',bal:r2(fv+C.Sp),tol};
  if(Math.abs(fv-C.S)<=tol)return {st:'ok',bal:fv,tol,settled:C.Sp>0.004&&Math.abs(fv-C.Sv)>tol};
  /* V5.9.6 — désaccord : la source la plus récente l'emporte. Relevé de la feuille postérieur à la dernière synchronisation Finary réussie
     (ex. dépôt validé chez Spiko après le dernier passage de Finary) → valeur de la feuille, signalée comme telle. */
  const fd=a.fsync?String(a.fsync).slice(0,10):'';if(C.d&&fd&&C.d>fd)return {st:'newer',bal:C.S,tol};
  return {st:'gap',bal:fv,tol}}
const spkStale=a=>!a.fid||!!a.fwarn||!a.fsync||daysBetween(String(a.fsync).slice(0,10),today())>5;
function spkApply(R,rep){const g=gsyCfg();const mode=spkMode();const grp={};
  R.acc.filter(x=>!x.arch).forEach(x=>{const a=spkAccFor(x,R);if(!a)return;(grp[a.id]=grp[a.id]||{a,xs:[]}).xs.push(x)});
  Object.values(grp).forEach(({a,xs})=>{const ks=new Set(xs.map(x=>x.k));
    const C={S:r2(sum(xs.map(x=>x.tot))),Sv:r2(sum(xs.map(x=>x.val||0))),Sp:r2(sum(xs.map(x=>x.pend||0))),I:r2(sum(xs.map(x=>isFinite(x.int)?x.int:0))),d:xs.map(x=>x.d).filter(Boolean).sort().pop()||null,n:xs.map(x=>x.n)};
    /* mouvements du Journal → mouvements du compte */
    const mine=R.ops.filter(o=>ks.has(o.k)&&o.f!==0);const inner=new Set();
    mine.forEach(o=>{if(!/^virementinterne/.test(o.ty)||inner.has(o))return;const tw=mine.find(p=>p!==o&&!inner.has(p)&&/^virementinterne/.test(p.ty)&&p.f===-o.f&&p.d===o.d);if(tw){inner.add(o);inner.add(tw)}});
    const want=new Set(mine.filter(o=>!inner.has(o)).map(o=>'gs-'+PV.k+'-'+hash(a.id+'|'+(o.ref||o.d+'|'+o.f+'|'+o.i))));
    D().txs=D().txs.filter(x=>!(x.acc===a.id&&String(x.id).startsWith('gs-'+PV.k+'-')&&!want.has(x.id)));
    const used=new Set();let added=0;
    mine.filter(o=>!inner.has(o)).forEach(o=>{const id='gs-'+PV.k+'-'+hash(a.id+'|'+(o.ref||o.d+'|'+o.f+'|'+o.i));if(D().txs.some(x=>x.id===id))return;
      const tw=D().txs.find(x=>x.acc===a.id&&!used.has(x.id)&&!String(x.id).startsWith('gs-'+PV.k+'-')&&Math.abs(x.a-o.f)<0.005&&Math.abs(daysBetween(x.d,o.d))<=4);if(tw){used.add(tw.id);return}
      D().txs.push({id,d:o.d,a:r2(o.f),l:t(PV.k+'.tx.'+(o.f>0?'in':'out'),{n:o.n})+(o.ref?' · '+o.ref:''),c:'transfer',acc:a.id,mc:1,src:'gsheet'});added++});
    const b0=+a.balance||0;let st,bal=b0,J=null;
    if(mode==='sheet'){bal=C.S;st='sheet';gsyDetach(a)}
    else if(spkStale(a)){bal=C.S;st=a.fid?'fb':'solo'}
    else{const fv=isFinite(+a.fval)?+a.fval:b0;J=spkJudge(a,fv,C);if(!isFinite(+a.fval))J.settled=false;st=J.st;bal=J.bal}
    if(Math.abs(bal-b0)>=0.005){a.balance=r2(bal);a.balAt=today();a.updatedAt=today()}
    /* V5.9.4 — intérêts capitalisés : série des « Intérêts cumulés » du Suivi gardée sur le compte (points de changement seulement) */
    a[PV.k+'Int']={};xs.forEach(x=>{const H=(R.hist||{})[x.k];if(!H)return;const L=Object.entries(H).sort((p,q)=>p[0].localeCompare(q[0]));const S=[];L.forEach(([d,c],i)=>{if(!S.length||Math.abs(S[S.length-1][1]-c)>1e-9||i===L.length-1)S.push([d,c])});if(S.length)a[PV.k+'Int'][x.k]=S});
    a[PV.k+'View']={at:today(),accs:R.acc.filter(x=>!x.arch).map(x=>({k:x.k,n:x.n,type:x.type,parent:x.parent,inv:x.inv||0,pend:x.pend||0,val:x.val||0,int:isFinite(x.int)?x.int:0,net:isFinite(x.net)?x.net:null,d:x.d||null,q:isFinite(x.q)?x.q:null,nav:isFinite(x.nav)?x.nav:null,fee:isFinite(x.fee)?x.fee:null,intG:isFinite(x.intG)?x.intG:null,mine:xs.includes(x)}))};
    const RT=spkRate(R);if(RT&&Math.abs((+a.rate||0)-RT.v)>=0.005){a.rate=RT.v;a.updatedAt=today()}
    a[PV.k]={rt:RT,st,S:C.S,Sv:C.Sv,Sp:C.Sp,I:C.I,d:C.d,n:C.n,fv:isFinite(+a.fval)?+a.fval:null,tol:J?r2(J.tol):null,settled:!!(J&&J.settled),at:today()};
    rep.liv.push({n:a.name,b0,b1:+a.balance||0,tx:added})});
  /* comptes Spiko qui ne sont plus rattachés : on retire le contrôle */
  D().accounts.forEach(a=>{if(a[PV.k]&&!grp[a.id])delete a[PV.k]})}
/* Finary garde la main en mode contrôle, mais l'argent en transit reste compté */
{const _fb=finBalApply;finBalApply=function(a,nv,force){a.fval=nv;
  if(a[PV.k]&&spkMode()==='check'&&a[PV.k].st!=='sheet'&&isFinite(nv)){const J=spkJudge(a,nv,{S:a[PV.k].S,Sv:a[PV.k].Sv,Sp:a[PV.k].Sp,d:a[PV.k].d});a[PV.k].st=J.st;a[PV.k].settled=!!J.settled;a[PV.k].fv=nv;a[PV.k].tol=r2(J.tol);nv=J.bal}
  return _fb(a,nv,force)}}

/* ---------- interface ---------- */
EXT.A[PV.k+'Mode']=v=>{const g=gsyCfg();if(v==='sheet'&&g[PV.k+'Mode']!=='sheet'&&S.ui.confirm!==PV.k+'m'){S.ui.confirm=PV.k+'m';render();return}S.ui.confirm=null;g[PV.k+'Mode']=v==='sheet'?'sheet':'check';save();gsySync(true,{only:[PV.k]})};
EXT.A[PV.k+'New']=v=>{const R=GSY.res[PV.k];const x=R&&R.acc.find(y=>y.k===v);if(!x)return;const a={id:uid(),name:PV.nm+' · '+x.n,inst:PV.nm,type:'mmf',cur:'EUR',balance:r2(x.tot),holdings:[],include:true,createdAt:today(),updatedAt:today(),opened:x.op||today(),src:'gsheet',gsAt:today()};
  D().accounts.push(a);gsyCfg().map[PV.k+':'+v]=a.id;save();toast(t('gsy.debtMade',{n:a.name}));gsySync(true,{only:[PV.k]})};
function spkStat(R){return t(PV.k+'.st',{n:R.acc.filter(x=>!x.arch).length,o:R.ops.length})}
const spkPill=a=>{const s=a&&a[PV.k];if(!s)return '';const c={ok:'good',pend:'acc',gap:'warn',fb:'warn',solo:'acc',sheet:'good',newer:'acc'}[s.st]||'';return `<span class="pill ${c}">${esc(t(PV.k+'.s.'+s.st))}</span>`};
function spkExtra(){const R=GSY.res[PV.k];const g=gsyCfg();const mode=spkMode();
  const head=`<div class="hrow" style="flex-wrap:wrap;gap:10px;margin-top:10px"><span class="note">${esc(t(PV.k+'.modeL'))}</span>${seg(PV.k+'Mode',[['check',t(PV.k+'.m.check')],['sheet',t(PV.k+'.m.sheet')]],S.ui.confirm===PV.k+'m'?'':mode,t(PV.k+'.modeL'))}</div>
    <p class="note" style="margin:6px 0 0">${esc(t(S.ui.confirm===PV.k+'m'?PV.k+'.m.confirm':PV.k+'.mH.'+mode))}</p>`;
  if(!R)return head;
  const rows=R.acc.filter(x=>!x.arch).map(x=>{const id=g.map[PV.k+':'+x.k];const a=id&&D().accounts.find(y=>y.id===id);
    const det=[t(PV.k+'.val',{v:moneyT(x.val||0,2)}),x.pend>0.004?t(PV.k+'.pend',{v:moneyT(x.pend,2)}):'',isFinite(x.int)&&x.int>0?t(PV.k+'.int',{v:moneyT(x.int,2)}):'',x.d?t(PV.k+'.at',{d:dateT(x.d,'short')}):''].filter(Boolean).join(' · ');
    const opts=D().accounts.filter(y=>!TYP[y.type]||!TYP[y.type].h||PV.is(y));
    return `<div class="row" style="flex-wrap:wrap;align-items:flex-start;gap:8px"><div class="m" style="min-width:180px;flex:1"><b>${esc(x.n)}</b><span style="white-space:normal">${esc(det)}</span></div>
      <div class="hrow" style="gap:8px;flex-wrap:wrap">${a?spkPill(a):''}<select data-f="gsyMap" data-k="${PV.k}:${esc(x.k)}" style="width:auto;max-width:220px;min-height:34px" aria-label="${esc(t('gsy.target'))}"><option value="">${esc(t('gsy.auto'))}</option>${opts.map(y=>`<option value="${y.id}"${y.id===id?' selected':''}>${esc(y.name)}</option>`).join('')}</select>${!a&&x.tot>0.004?`<button class="btn sec sm" data-a="${PV.k}New" data-v="${esc(x.k)}">${ico('plus')}${esc(t('gsy.debtNew'))}</button>`:''}</div></div>${R.ops.filter(o=>o.k===x.k&&o.st==='pend'&&o.f>0).map(o=>{const D=spkDue(o);return `<div class="row" style="padding-left:14px"><span class="av sm" style="--c:var(${D.st==='late'?'--warn':'--k1'})">${ico('cal')}</span><div class="m"><b style="font-weight:500;white-space:normal">${esc(spkDueT(o))}</b><span style="white-space:normal">${esc(t(PV.k+'.dueS',{p:D.C.l,c:D.C.cut,h:D.C.val}))}</span></div></div>`}).join('')}`}).join('');
  const accs=D().accounts.filter(a=>a[PV.k]);
  return head+`<div class="list" style="margin-top:8px">${rows}</div>`+accs.map(a=>`<div class="callout" style="margin-top:10px">${spkMsg(a)}</div>`).join('')}
/* V5.9.2 — l'interface Spiko (et donc Finary) affiche déjà le dépôt « En cours » dans le solde : tant que l'heure de validation
   n'est pas passée, un solde Finary égal à valeur + en cours ne prouve pas que le dépôt est réglé → pas de suggestion « Réglé » trop tôt. */
function spkSetNow(a){const s=a&&a[PV.k];if(!s||!s.settled)return false;const P=(GSY.res[PV.k]&&GSY.res[PV.k].ops||[]).filter(o=>o.st==='pend'&&o.f>0&&(s.n||[]).includes(o.n));return !P.length||P.some(o=>spkDue(o).st!=='wait')}

/* V5.9.3 — rendement : Spiko affiche le rendement annualisé des 31 derniers jours, net de frais, recalculé chaque jour.
   Vigie prend la dernière valeur de la colonne « Taux annualisé observé » du Suivi ; à défaut, il le recalcule à partir
   de deux valeurs liquidatives relevées à au moins 7 jours d'écart (la paire la plus proche de 31 jours) : (VL1 ÷ VL0)^(365 ÷ jours) − 1. */
function spkRate(R){if(R.rt&&isFinite(R.rt.v)){const x=Math.abs(R.rt.v)<0.5?R.rt.v*100:R.rt.v;return {v:+x.toFixed(2),src:R.rt.src||'sheet',d:R.rt.d}}
  const by={};(R.navs||[]).forEach(x=>{by[x.d]=x.nav});const L=Object.entries(by).sort((x,y)=>x[0].localeCompare(y[0]));if(L.length<2)return null;
  const [d1,n1]=L[L.length-1];let best=null;L.slice(0,-1).forEach(([d0,n0])=>{const j=daysBetween(d0,d1);if(j>=7&&(!best||Math.abs(j-31)<Math.abs(best.j-31)))best={d0,n0,j}});
  if(!best||!(best.n0>0))return null;const v=(Math.pow(n1/best.n0,365/best.j)-1)*100-(R.fee||0)*100;return isFinite(v)?{v:+v.toFixed(2),src:'nav',d:d1,days:best.j}:null}
function spkMsg(a){const s=a[PV.k];if(!s)return '';const M=v=>moneyT(v,2);
  const L=s.st==='ok'?t(PV.k+'.m.ok',{a:a.name,v:M(s.fv!=null?s.fv:a.balance)}):s.st==='pend'?t(PV.k+'.m.pend',{a:a.name,f:M(s.fv||0),p:M(s.Sp),v:M(a.balance)}):s.st==='gap'?t(PV.k+'.m.gap',{a:a.name,f:M(s.fv||0),s:M(s.S),g:moneyT(Math.abs((s.fv||0)-s.S),2)}):s.st==='newer'?t(PV.k+'.m.newer',{a:a.name,f:M(s.fv||0),v:M(s.S),d:a.fsync?dateT(String(a.fsync).slice(0,10),'short'):'—',r:s.d?dateT(s.d,'short'):'—'}):s.st==='fb'?t(PV.k+'.m.fb',{a:a.name,v:M(s.S)}):s.st==='solo'?t(PV.k+'.m.solo',{a:a.name,v:M(s.S)}):t(PV.k+'.m.sheetS',{a:a.name,v:M(s.S)});
  const P=(GSY.res[PV.k]&&GSY.res[PV.k].ops||[]).filter(o=>o.st==='pend'&&o.f>0&&(s.n||[]).includes(o.n));
  return `<b>${esc(t(PV.k+'.ctlT'))}</b> ${spkPill(a)}<p style="margin:6px 0 0">${esc(L)}${spkSetNow(a)?' '+esc(t(PV.k+'.settled')):''}</p>${s.rt?`<p class="note" style="margin:4px 0 0">${esc(t(PV.k+'.rate.'+s.rt.src,{v:numT(s.rt.v,2),d:dateT(s.rt.d,'short'),n:s.rt.days||''}))}</p>`:''}${P.map(o=>`<p class="note" style="margin:4px 0 0">${esc(spkDueT(o))}</p>`).join('')}`}
{const _ap=EXT.V.acct;EXT.V.acct=function(){const h=_ap();const a=D().accounts.find(x=>x.id===S.ui.accId);if(!a||!a[PV.k])return h;return h.replace('<div class="pgmain">','<div class="pgmain"><div class="callout" style="margin:0 0 14px">'+spkMsg(a)+'</div>')}}
{const _wi=watchItems;watchItems=function(){const L=_wi();try{if(gsyCfg().files[PV.k])D().accounts.filter(a=>a[PV.k]).forEach(a=>{const s=a[PV.k];
  if(s.st==='gap')L.push({lvl:'warn',ic:'alert',l:t(PV.k+'.w.gap',{a:a.name}),s:t(PV.k+'.w.gapS',{f:moneyT(s.fv||0,2),s:moneyT(s.S,2)}),act:'acc',v:a.id,prio:7});
  else if(s.st==='fb')L.push({lvl:'info',ic:'sheet',l:t(PV.k+'.w.fb',{a:a.name}),s:t(PV.k+'.w.fbS',{v:moneyT(s.S,2)}),act:'acc',v:a.id,prio:4});
  if(GSY.res[PV.k])GSY.res[PV.k].ops.filter(o=>o.st==='pend'&&o.f>0&&(s.n||[]).includes(o.n)&&spkDue(o).st==='late').forEach(o=>L.push({lvl:'warn',ic:'cal',l:t(PV.k+'.w.late',{a:a.name}),s:spkDueT(o),act:'go',v:'sources',prio:6}));
  if(s.st!=='gap'&&spkSetNow(a))L.push({lvl:'info',ic:'sheet',l:t(PV.k+'.w.set',{a:a.name}),s:t(PV.k+'.settled'),act:'go',v:'sources',prio:2})});L.sort((x,y)=>y.prio-x.prio)}catch(e){}return L}}

/* ---------- V5.9.4 — espace Spiko : les mêmes chiffres que la feuille, intérêts dans Revenus passifs ---------- */
function spkMonthly(a){const by={};Object.values(a[PV.k+'Int']||{}).forEach(S=>{let prev=0;S.forEach(([d,c])=>{const inc=c-prev;prev=c;if(Math.abs(inc)<1e-9)return;const m=d.slice(0,7);by[m]=by[m]||{m,d,v:0};by[m].v+=inc;if(d>by[m].d)by[m].d=d})});return Object.values(by).sort((x,y)=>x.m.localeCompare(y.m))}
/* intérêts reçus = hausse des intérêts cumulés entre deux relevés du Suivi, regroupée par mois (la somme redonne exactement le cumul de la feuille) */
{const _rl=receivedList;receivedList=function(from,to){const out=_rl(from,to);try{D().accounts.forEach(a=>{if(!a[PV.k+'Int']||a.include===false)return;const by={};
  Object.values(a[PV.k+'Int']).forEach(S=>{let prev=0;S.forEach(([d,c])=>{const inc=c-prev;prev=c;if(d<from||d>to||Math.abs(inc)<1e-9)return;const m=d.slice(0,7);by[m]=by[m]||{d,v:0};by[m].v+=inc;if(d>by[m].d)by[m].d=d})});
  Object.values(by).forEach(x=>{if(x.v>0.000001)out.push({d:x.d,v:x.v,name:t(PV.k+'.recv'),isin:'',acc:a,type:'int',src:PV.k})})});out.sort((x,y)=>y.d.localeCompare(x.d))}catch(e){}return out}}
/* projection : le rendement des 31 derniers jours s'applique jour après jour → réparti sur les 12 mois, pas versé en décembre */
{const _pi=passiveIncome;passiveIncome=function(){const P=_pi();try{P.lines.forEach(l=>{if(l.type!=='int'||!l.acc||!l.acc[PV.k+'View']||l.h||!(l.months&&l.months.length===1&&l.months[0]===12))return;P.months[11].int-=l.amount;for(let m=0;m<12;m++)P.months[m].int+=l.amount/12;l.months=[1,2,3,4,5,6,7,8,9,10,11,12];l.name=t(PV.k+'.piName',{a:l.acc.name});l.src='spiko'})}catch(e){}return P}}
function spkSpaceHTML(a){const V=a&&a[PV.k+'View'];if(!V||!V.accs||!V.accs.length)return '';const L=V.accs;const M=v=>moneyT(v,2);
  const S=k=>sum(L.map(x=>+x[k]||0));const I=S('int'),Vl=S('val'),Iv=S('inv'),Pd=S('pend');const nets=L.filter(x=>x.net!=null);const Nt=nets.length?sum(nets.map(x=>x.net)):null;
  const fe=L.filter(x=>x.fee!=null);const FE=fe.length?sum(fe.map(x=>x.fee)):null;const IG=FE!=null?sum(L.map(x=>x.intG!=null?x.intG:(+x.int||0))):0;const rt=a[PV.k]&&a[PV.k].rt;const last=L.map(x=>x.d).filter(Boolean).sort().pop();const q=L.find(x=>x.nav!=null);
  const mon=spkMonthly(a).slice(-12).reverse();const g=gsyCfg();const id=g.files[PV.k];
  const k=(l,v,c)=>`<div class="kpi"><div class="eyebrow">${esc(l)}</div><div class="hero-v" style="font-size:20px"><span class="${c||''}">${v}</span></div></div>`;
  return `<div class="card" style="margin:0 0 14px"><div class="ch"><div><h2>${esc(t(PV.k+'.sp.t'))}</h2><p>${esc(t(PV.k+'.sp.s',{d:last?dateT(last,'short'):'—'}))}</p></div><div class="act">${id?`<a class="btn ghost sm" href="https://docs.google.com/spreadsheets/d/${esc(id)}/edit" target="_blank" rel="noopener">${esc(t('gs.open'))}</a>`:''}</div></div>
  <div class="kpis k4" style="margin:0 0 12px">${k(t(PV.k+'.sp.val'),esc(M(Vl)))}${k(t(PV.k+'.sp.int'),(I<0?'':'+')+esc(ciX(I,Math.abs(I)<1?4:2)),'good')}${k(t(PV.k+'.sp.inv'),esc(M(Iv)))}${k(t(PV.k+'.sp.pend'),esc(M(Pd)))}</div>
  <p class="note" style="margin:0 0 10px">${[rt?t(PV.k+'.sp.rate',{v:numT(rt.v,2)}):'',Nt!=null?t(PV.k+'.sp.net',{v:M(Nt)}):'',q&&q.nav?t(PV.k+'.sp.nav',{v:numT(q.nav,q.nav>10?4:6)}):'',FE!=null?t(PV.k+'.sp.fee',{v:ciX(FE,Math.abs(FE)<1?4:2),g:ciX(IG,Math.abs(IG)<1?4:2)}):''].filter(Boolean).map(esc).join(' · ')}</p>
  <div class="list">${L.map(x=>`<div class="row" style="flex-wrap:wrap;gap:10px"><div class="m" style="min-width:160px;flex:1"><b>${esc(x.n)}</b><span>${esc([x.type,x.parent?t(PV.k+'.sp.sub',{p:x.parent}):'',x.mine?'':t(PV.k+'.sp.unl')].filter(Boolean).join(' · '))}</span></div><div style="text-align:right"><div>${esc(M(x.val+x.pend))}</div><div class="note"><span class="${x.int<0?'bad':'good'}">${x.int<0?'':'+'}${esc(ciX(x.int,Math.abs(x.int)<1?4:2))}</span>${x.q!=null?' · '+esc(t(PV.k+'.sp.parts',{q:numT(x.q,5)})):''}</div></div></div>`).join('')}</div>
  ${mon.length?`<div class="sec-t" style="margin-top:12px"><h2>${esc(t(PV.k+'.sp.mon'))}</h2></div><div class="list">${mon.map(x=>`<div class="row"><div class="m"><b style="font-weight:500">${esc(monthT(x.m))}</b><span>${esc(t(PV.k+'.sp.monS',{d:dateT(x.d,'short')}))}</span></div><span class="${x.v>=0?'good':'bad'}">${x.v>=0?'+':''}${esc(ciX(x.v,Math.abs(x.v)<1?4:2))}</span></div>`).join('')}</div>`:''}
  <p class="note" style="margin:10px 0 0">${esc(t(PV.k+'.sp.n'))}</p></div>`}
{const _ap=EXT.V.acct;EXT.V.acct=function(){const h=_ap();const a=D().accounts.find(x=>x.id===S.ui.accId);const c=spkSpaceHTML(a);return c?h.replace('<div class="pgmain">','<div class="pgmain">'+c):h}}

/* ---------- V5.9.9 — Spiko dans « Livrets et épargne » : intérêts gagnés chaque jour, pas la règle des quinzaines ---------- */
function spkDaily(a){const S=a[PV.k+'Int']||{};const ks=Object.keys(S);const dates=[...new Set(ks.flatMap(k=>S[k].map(p=>p[0])))].sort();const last={};const out=[];let prev=0;
  dates.forEach(d=>{ks.forEach(k=>{const p=S[k].find(x=>x[0]===d);if(p)last[k]=p[1]});const c=sum(Object.values(last));out.push({d,c,inc:c-prev});prev=c});return out}
function spkLivCard(a){const V=a[PV.k+'View'];const r=+a.rate||0;const X=v=>ciX(v,Math.abs(v)<1?4:2);
  const top=`<div class="hrow" style="justify-content:space-between"><b>${esc(a.name)}</b><span class="muted" title="${esc(t(PV.k+'.lv.rateT'))}">${esc(pctT(r/100,2))}</span></div>`;
  if(!V)return `<div class="envacc">${top}<p class="note" style="margin:8px 0 0">${esc(t(PV.k+'.lv.noSheet'))}</p></div>`;
  const mine=V.accs.filter(x=>x.mine);const I=sum(mine.map(x=>+x.int||0));const B=+accValue(a)||0;
  const D=spkDaily(a);const lastD=D.filter(x=>Math.abs(x.inc)>1e-9).slice(-1)[0];const mo=today().slice(0,7);const M=sum(D.filter(x=>x.d.slice(0,7)===mo).map(x=>x.inc));
  const open=a.opened||(D[0]&&D[0].d)||null;const y=B*r/100;
  const head=`<div class="lvint"><div><span class="muted">${esc(t(PV.k+'.lv.acc',{d:open?dateT(open):'—'}))}</span><b>${esc(X(I))}</b></div>
    <div class="lvsub"><span>${esc(t(PV.k+'.lv.month',{m:monthT(mo),v:X(M)}))}</span>${lastD?`<span>${esc(t(PV.k+'.lv.last',{d:dateT(lastD.d,'short'),v:X(lastD.inc)}))}</span>`:''}</div></div>`;
  const FEv=sum(mine.map(x=>+x.fee||0));const how=`<p class="note" style="margin:6px 0 0">${esc(t(PV.k+'.lv.rule'))}</p>${mine.some(x=>x.fee!=null)?`<p class="note" style="margin:4px 0 0">${esc(t(PV.k+'.lv.fee',{v:ciX(FEv,Math.abs(FEv)<1?4:2)}))}</p>`:''}${r?`<p class="note" style="margin:4px 0 0">${esc(t(PV.k+'.lv.proj',{m:moneyT(y/12,2),y:moneyT(y,2),r:pctT(r/100,2)}))}</p>`:''}`;
  const rows=D.slice(-31).reverse().map(x=>`<tr><td>${esc(dateT(x.d,'short'))}</td><td>${x.inc>=0?'+':''}${esc(ciX(x.inc,4))}</td><td>${esc(ciX(x.c,4))}</td></tr>`).join('');
  const det=`<details class="lvd"><summary>${esc(t(PV.k+'.lv.how'))}</summary>
    <ol class="notes" style="margin-top:8px"><li>${esc(t(PV.k+'.lv.r1'))}</li><li>${esc(t(PV.k+'.lv.r2'))}</li><li>${esc(t(PV.k+'.lv.r3'))}</li><li>${esc(t(PV.k+'.lv.r4'))}</li></ol>
    ${rows?`<p class="lab" style="margin:12px 0 4px">${esc(t(PV.k+'.lv.tabT'))}</p><div class="tw" style="box-shadow:none"><table class="lvt"><thead><tr><th>${esc(t(PV.k+'.lv.th1'))}</th><th>${esc(t(PV.k+'.lv.th2'))}</th><th>${esc(t(PV.k+'.lv.th3'))}</th></tr></thead><tbody>${rows}</tbody></table></div>`:''}
    <p class="note" style="margin-top:8px">${esc(t(PV.k+'.lv.fin'))}</p></details>`;
  return `<div class="envacc">${top}${head}${how}${det}</div>`}
{const _lc=livCardHTML;livCardHTML=function(a){return a&&(a[PV.k+'View']||PV.is(a))?spkLivCard(a):_lc(a)}}

return {apply:spkApply,stat:spkStat,extra:spkExtra,is:PV.is,card:spkLivCard,PV}}
FSM_REG.spk=fsmMake({k:'spk',nm:'Spiko',is:a=>/spiko/i.test((a.inst||'')+' '+(a.name||'')),cut:SPK_CUT});
FSM_REG.plm=fsmMake({k:'plm',nm:'Plum',is:a=>/\bplum\b/i.test((a.inst||'')+' '+(a.name||'')),cut:PLM_CUT,fee:true});
/* ---------- V5.10 — « Liquidités rémunérées » : Spiko et Plum rangés ensemble dans les liquidités (ni épargne, ni compte-titres) ---------- */
function mmfIs(a){return Object.values(FSM_REG).some(M=>M.is(a))}
/* au démarrage : un compte Spiko ou Plum encore classé « Autre épargne » ou « Compte-titres » passe en « Liquidités rémunérées ».
   Les positions d'un compte-titres (une seule ligne, le fonds monétaire) deviennent son solde ; elles sont gardées dans holdBak. */
function mmfMigrate(){let n=0;D().accounts.forEach(a=>{if(!mmfIs(a)||a.type==='mmf'||!['savingsOther','cto'].includes(a.type))return;
  const was=TYP[a.type]||{};if(was.h){const v=r2(sum((a.holdings||[]).map(h=>hVal(h,a)))+(+a.cash||0));a.holdBak={at:today(),type:a.type,holdings:a.holdings||[],cash:+a.cash||0};a.holdings=[];delete a.cash;a.balance=v;a.balAt=today()}
  a.mmfFrom=a.type;a.type='mmf';a.updatedAt=today();n++});return n}
EXT.boot.push(d=>{setTimeout(()=>{if(S.data!==d||S.demo)return;try{if(mmfMigrate()){save();if(S.phase==='app'&&!S.ui.ovl)render()}}catch(e){console.error(e)}},400)});
/* page « Liquidités rémunérées » : une carte par compte, avec les intérêts gagnés chaque jour d'après ta feuille */
{const _er=envRules;envRules=function(k,accs){const h=_er(k,accs);if(k!=='mmf'||!h)return h;try{
  const i=h.indexOf('<ul class="rules">');if(i<0)return h;const cards=accs.map(a=>{const M=Object.values(FSM_REG).find(x=>x.is(a));return M?M.card(a):''}).join('');
  return h.slice(0,i)+cards+h.slice(i)}catch(e){return h}}}
