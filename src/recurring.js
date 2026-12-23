// Predict upcoming recurring activity in the current month from posted, included transactions.
function predictRecurring(transactions, now = new Date()) {
  const day = 86400000;
  const current = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = Date.UTC(now.getFullYear(), now.getMonth(), 1);
  const targetEnd = Date.UTC(now.getFullYear(), now.getMonth() + 1, 1);
  const groups = new Map();
  for (const t of transactions) {
    if (t.excluded || t.pending || !Number.isFinite(t.amount) || !t.amount || !t.name || !t.account_id || (t.amount < 0 && t.category !== 'Income')) continue;
    const date = Date.parse(t.date + 'T00:00:00Z');
    if (!Number.isFinite(date) || date > current) continue;
    const normalized = t.name.toLowerCase().replace(/\b\d{4,}\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    if (!normalized) continue;
    const key = JSON.stringify([t.account_id, t.amount < 0 ? 'in' : 'out', normalized]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({...t, dateMs: date});
  }
  const output = [];
  for (const list of groups.values()) {
    list.sort((a,b) => a.dateMs-b.dateMs);
    // A merchant appearing multiple times on one day is not evidence of separate cycles.
    const unique = list.filter((t,i) => i===0 || t.dateMs !== list[i-1].dateMs);
    const candidates = unique.slice(-6);
    // Try the longest recent run first, dropping older activity if it disrupts a new pattern.
    for (let start=0; start<=candidates.length-2; start++) {
    const recent = candidates.slice(start), last = recent[recent.length-1];
    const subscription = last.amount > 0 && (/\b(netflix|spotify|hulu|disney|youtube|apple music|icloud|prime membership|subscription|membership)\b/i.test(last.name) || /^(utilities|housing)$/i.test(last.category));
    // Two closely aligned monthly charges with the same amount are a possible recurring bill.
    const twoMatchingCharges = last.amount > 0 && recent.length === 2 && Math.abs(recent[0].amount-last.amount)<0.01 && Math.abs(new Date(recent[0].dateMs).getUTCDate()-new Date(last.dateMs).getUTCDate())<=2 && (last.dateMs-recent[0].dateMs)/day>=27 && (last.dateMs-recent[0].dateMs)/day<=33;
    if (recent.length < (subscription || twoMatchingCharges ? 2 : 3)) continue;
    const gaps = recent.slice(1).map((t,i) => (t.dateMs-recent[i].dateMs)/day);
    const cycles = [
      {name:'Weekly', days:7, min:6, max:8},
      {name:'Every 2 weeks', days:14, min:12, max:16},
      {name:'Monthly', days:30.44, min:25, max:35},
      {name:'Yearly', days:365.25, min:350, max:380}
    ];
    // Semimonthly payroll follows calendar dates rather than a fixed 14-day interval.
    const dayNumbers = recent.map(t=>new Date(t.dateMs).getUTCDate());
    const firstHalf = dayNumbers.filter(d=>d>=12 && d<=18);
    const secondHalf = dayNumbers.filter(d=>d>=27);
    const semimonthly = last.amount<0 && recent.length>=3 && !gaps.every(g=>g===14) && firstHalf.length>0 && secondHalf.length>0 && firstHalf.length+secondHalf.length===recent.length && gaps.every(g=>g>=10&&g<=20) && dayNumbers.every((d,i)=>i===0 || (d<=18)!==(dayNumbers[i-1]<=18));
    const cycle = semimonthly ? {name:'Twice a month',max:20} : cycles.find(c => gaps.every(g => g>=c.min && g<=c.max));
    if (!cycle || current-last.dateMs > cycle.max*1.6*day) continue;
    // Base the amount on the latest charges so an old price change does not hide a stable pattern.
    const amounts = recent.slice(-3).map(t=>Math.abs(t.amount)).sort((a,b)=>a-b);
    const estimate = amounts.length%2 ? amounts[(amounts.length-1)/2] : (amounts[amounts.length/2-1]+amounts[amounts.length/2])/2;
    const tolerance = last.amount < 0 ? 0.35 : 0.2;
    if (amounts.some(a=>Math.abs(a-estimate)>Math.max(2,estimate*tolerance))) continue;
    const dates=[];
    if (semimonthly) {
      const y=new Date(targetStart).getUTCFullYear(), m=new Date(targetStart).getUTCMonth();
      const medianDay = values => {const sorted=[...values].sort((a,b)=>a-b); return sorted[Math.floor(sorted.length/2)];};
      const endOfMonth=new Date(Date.UTC(y,m+1,0)).getUTCDate();
      dates.push(Date.UTC(y,m,medianDay(firstHalf)),Date.UTC(y,m,Math.min(medianDay(secondHalf),endOfMonth)));
    } else if (cycle.name === 'Monthly' || cycle.name === 'Yearly') {
      const latest = new Date(last.dateMs), anchor=latest.getUTCDate();
      // Use the observed day of month; clamp dates such as the 31st in shorter months.
      const y=new Date(targetStart).getUTCFullYear(), m=new Date(targetStart).getUTCMonth();
      if (cycle.name === 'Monthly' || latest.getUTCMonth()===m) dates.push(Date.UTC(y,m,Math.min(anchor,new Date(Date.UTC(y,m+1,0)).getUTCDate())));
    } else {
      let next=last.dateMs;
      while(next<targetStart) next+=cycle.days*day;
      while(next<targetEnd){dates.push(next);next+=cycle.days*day;}
    }
    for(const date of dates.filter(date=>date>=current && date>last.dateMs)) output.push({name:last.name, account_id:last.account_id, account:last.account, category:last.category, income:last.amount<0, amount:estimate, date:new Date(date).toISOString().slice(0,10), frequency:cycle.name, confidence:recent.length>=3?'Likely':'Possible', observations:recent.length});
    break;
    }
  }
  return output.sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
}
