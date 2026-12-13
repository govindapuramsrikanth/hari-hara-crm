export function estimate(values:string[]) {
  if(values.length!==5 || values.some(v=>!/^\d{1,8}(\.\d{1,2})?$/.test(v))) return null;
  const [investment,count,price,cost,fixed]=values.map(Number);
  if(!investment || !count || !Number.isInteger(count) || !price) return null;
  const paise=(n:number)=>Math.round(n*100);
  const daily=count*(paise(price)-paise(cost))-paise(fixed);
  if(!Number.isSafeInteger(daily)) return null;
  return {daily,days:daily>0?Math.ceil(paise(investment)/daily):null};
}
