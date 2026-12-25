// Count only predictions not already represented by a transaction in this month.
function expectedRemaining(predictions, transactions, now = new Date()) {
  const month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
  const normalize=name=>String(name||'').toLowerCase().replace(/\b\d{4,}\b/g,'').replace(/[^a-z0-9]+/g,' ').trim();
  const actual=transactions.filter(t=>!t.excluded && t.date?.startsWith(month) && Number.isFinite(t.amount) && t.amount!==0);
  const used=new Set();let income=0,spend=0;
  for(const p of predictions){
    if(!p.date.startsWith(month))continue;
    const predictionDate=Date.parse(p.date+'T00:00:00Z');let match=-1,best=Infinity;
    for(let i=0;i<actual.length;i++){
      const t=actual[i];if(used.has(i)||t.account_id!==p.account_id||(t.amount<0)!==p.income||normalize(t.name)!==normalize(p.name))continue;
      if(p.income?t.category!=='Income':t.category==='Income')continue;
      const difference=Math.abs(Date.parse(t.date+'T00:00:00Z')-predictionDate)/86400000;
      const allowed=Math.max(2,p.amount*(p.income?0.35:0.2));
      if(difference<=7&&Math.abs(Math.abs(t.amount)-p.amount)<=allowed&&difference<best){best=difference;match=i}
    }
    if(match>=0)used.add(match);else if(p.income)income+=p.amount;else spend+=p.amount;
  }
  return {income,spend};
}
