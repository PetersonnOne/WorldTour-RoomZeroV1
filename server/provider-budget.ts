// Provider attempts reserve capacity before any billable transport, including failures.
export interface ProviderBudget {reserve(seconds?:number):boolean;close?():void}
export function validProviderSeconds(seconds:number):boolean{return Number.isFinite(seconds)&&seconds>=0&&seconds<=30;}
export function memoryProviderBudget():ProviderBudget{
  let attempts=0,audioSeconds=0;
  return {reserve(seconds=0){if(!validProviderSeconds(seconds)||attempts>=100||audioSeconds+seconds>600)return false;attempts++;audioSeconds+=seconds;return true;}};
}
// Isolated tools/tests default to process-local capacity. The API installs its durable ledger before listening.
let active:ProviderBudget=memoryProviderBudget();
export function installProviderBudget(budget:ProviderBudget):void{active.close?.();active=budget;}
export function closeProviderBudget():void{active.close?.();active={reserve:()=>false};}
export function reserveProviderAttempt(seconds=0):boolean{try{return active.reserve(seconds);}catch{return false;}}
