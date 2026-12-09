import { formatBalance } from "../utils/formatBalance.js";
import {resolveApiGameId} from '../api/gameApiIds.js';
import {getAwardedFreeSpinCount} from '../utils/freeSpins.js';
const memory = new Map();
const keyFor = context => 'slot:free-spin-series:v1:' + JSON.stringify([String(context.playerId ?? context.userId ?? context.idUser), resolveApiGameId(context)]);
const read = context => {
 const key=keyFor(context);
 try { const raw=globalThis.window?.localStorage?.getItem(key); if(raw) { const value=JSON.parse(raw); memory.set(key,value); return value; } } catch {}
 return memory.get(key) ?? null;
};
const save = (context,value) => {
 const key=keyFor(context); memory.set(key,value);
 try { globalThis.window?.localStorage?.setItem(key,JSON.stringify(value)); } catch {}
 return value;
};
const playedInSeries = value => !value ? 0 : value.counterMode === 'lifetime' && value.baseline != null
 ? Math.max(0,(value.played ?? 0)-value.baseline)
 : Math.max(0,value.played ?? 0);
const snapshot = value => {
 const played=playedInSeries(value), total=value?.total ?? 0;
 return {freeSpinsWinTotal:value ? (value.winMinor == null ? null : value.winMinor / 100) : 0,freeSpinsTotal:total,freeSpinsPlayed:played,freeSpinsLeft:Math.max(0,total-played)};
};
export const freeSpinSeries = {
 holdDisplayBalance(context,balance,{subtractPaid=false}={}) {
  if(context.mode === "embedded")return;
  const value=read(context);
  if(!value || value.balanceHold || !Number.isFinite(balance))return;
  const paidMinor=(value.payments ?? []).filter(card=>card.paid).reduce((sum,card)=>sum+card.winMinor,0);
  save(context,{...value,balanceHold:{baseMinor:Math.max(0,Math.round(Number(formatBalance(balance)) * 100)-(subtractPaid?paidMinor:0)),released:false}});
 },
 getHeldDisplayBalance(context) {
  if(context.mode === "embedded")return null;
  const hold=read(context)?.balanceHold;
  return hold && !hold.released ? hold.baseMinor/100 : null;
 },
 rememberConfirmedBalance(context,balance) {
  const value=read(context);
  if(!value?.balanceHold || !Number.isFinite(balance))return;
  save(context,{...value,balanceHold:{...value.balanceHold,confirmedMinor:Math.round(Number(formatBalance(balance)) * 100)}});
 },
 releaseDisplayBalance(context,{backendManagedWallet=false,fallbackBalance}={}) {
  if(context.mode === "embedded")return null;
  const value=read(context),hold=value?.balanceHold;
  if(!hold || hold.released || snapshot(value).freeSpinsLeft>0 ||
     (value.payments ?? []).some(card=>card.winMinor>0 && !card.paid))return null;
  const balance=backendManagedWallet
   ? hold.confirmedMinor == null ? fallbackBalance : hold.confirmedMinor/100
   : value.winMinor == null ? null : (hold.baseMinor+value.winMinor)/100;
  if(!Number.isFinite(balance))return null;
  save(context,{...value,balanceHold:{...hold,released:true}});
  return balance;
 },
 getCompletionSummary(context,currency) {
  const value=read(context);
  const id=value?.awardIds?.[0];
  if(id == null || value.winMinor == null || !Number.isSafeInteger(value.winMinor) || value.winMinor<0 ||
     typeof currency !== 'string' || !currency.trim())return null;
  return {id:'local-series:'+id,totalWin:(value.winMinor/100).toFixed(2),currency};
 },
 getPayments(context) {return (read(context)?.payments ?? []).filter(card=>card.winMinor>0);},
 getPaidTotal(context) {return (read(context)?.payments ?? []).filter(p=>p.paid).reduce((sum,p)=>sum+p.winMinor,0)/100;},
 preparePayment(context,id,requestId) {
  const value=read(context);
  const card=value?.payments?.find(p=>String(p.idCard)===String(id));
  if(!card)throw new Error('Unknown free-spin card');
  if(card.paymentRequestId)return card.paymentRequestId;
  save(context,{...value,payments:value.payments.map(p=>p===card?{...p,paymentRequestId:requestId}:p)});
  return requestId;
 },
 markPaid(context,id,balance) {
  const value=read(context);
  if(!value)return;
  save(context,{...value,payments:(value.payments ?? []).map(p=>String(p.idCard)===String(id)?{...p,paid:true,balance}:p)});
  this.rememberConfirmedBalance(context,balance);
 },
 read(context) { const value=read(context); return value ? snapshot(value) : null; },
 // Persist confirmed results before refreshing counters; retries must not add them twice.
 recordResult(context,result,isFreeSpin) {
  const award=getAwardedFreeSpinCount(result);
  if(!award && !isFreeSpin)return;
  const id=result.idCard ?? result.requestId;
  if(id == null)throw new Error('A confirmed free-spin result requires an identity');
  const key=String(id);
  let value=read(context);
  if(value?.resultIds?.includes(key) || value?.awardIds?.includes(key))return;
  if(!isFreeSpin)value={total:0,played:0,awardIds:[],resultIds:[],winMinor:0,payments:[]};
  // Older sessions may have counts but no monetary history. Do not invent their total.
  if(!value)return;
  // WinSum is the server amount for this spin. Never substitute display/base fields.
  const win=Number(result.WinSum ?? 0);
  if(!Number.isFinite(win)||win<0)throw new Error('Invalid free-spin win');
  save(context,{
   ...value,total:value.total+award,
   played:value.played+(isFreeSpin && result.backendManagedWallet != null ? 1 : 0),
   payments:isFreeSpin && win>0 ? [...(value.payments ?? []),{idCard:result.idCard,winMinor:Math.round(win*100),paid:result.creditedToBalance === true}] : (value.payments ?? []),
   winMinor:value.winMinor == null ? null : value.winMinor+(isFreeSpin ? Math.round(win*100) : 0),
   resultIds:[...(value.resultIds ?? []),key],
   awardIds:award ? [...(value.awardIds ?? []),key] : (value.awardIds ?? [])
  });
 }, reconcile(context,played,{isFreeSpin=false}={}) {
  const value=read(context);
  if(!value) {
   if(isFreeSpin)throw Object.assign(new Error('Cannot restore free spins without the locally saved award history'),{code:'FREE_SPIN_HISTORY_MISSING'});
   return snapshot(null);
  }
  if(!Number.isSafeInteger(played) || played<0)throw Object.assign(new Error('Invalid free-spin counter'),{code:'BACKEND_RESPONSE_ERROR'});
  // /freespins can return 0 on the first normal spin after the bonus.
  // A finished series is immutable until recordResult starts a new award.
  // Retain its winnings/payment ledger, including any unconfirmed payments.
  if(snapshot(value).freeSpinsLeft===0)return snapshot(value);
  // A confirmed local result can be newer than the eventually-consistent
  // counter endpoint. Never move the played count backwards on recovery.
  const localPlayed=playedInSeries(value);
  if(played <= value.total) {
   return snapshot(save(context,{...value,counterMode:'current',baseline:undefined,played:Math.max(localPlayed,played)}));
  }
  const baseline=value.counterMode === 'lifetime' && value.baseline != null
   ? value.baseline : Math.max(0,played-localPlayed);
  const absoluteLocal=baseline+localPlayed;
  return snapshot(save(context,{...value,counterMode:'lifetime',baseline,played:Math.max(absoluteLocal,played)}));
 }
};
