const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const predict = vm.runInNewContext(fs.readFileSync('src/recurring.js','utf8') + '\npredictRecurring');
const now = new Date(2026, 11, 15);
const tx = (name, date, amount, category='Shopping', account_id='card', extra={}) => ({name,date,amount,category,account_id,...extra});
const records = [
  ...['2026-10-05','2026-11-05','2026-12-05'].map(d=>tx('Rent',d,1500,'Housing')),
  ...['2026-11-30','2026-12-14'].map(d=>tx('Payroll',d,-1200,'Income','bank')),
  ...['2026-10-29','2026-11-29','2026-12-13'].map(d=>tx('Gym',d,25,'Shopping')),
  ...['2026-11-10','2026-12-10'].map(d=>tx('Netflix',d,15)),
  ...['2026-10-01','2026-11-01','2026-12-01'].map(d=>tx('Transfer',d,100,'Transfer','bank',{excluded:true})),
  ...['2026-07-01','2026-08-01','2026-09-01'].map(d=>tx('Old bill',d,30)),
  ...['2026-10-02','2026-11-02','2026-12-02'].map(d=>tx('Pending',d,30,'Shopping','card',{pending:true})),
  ...['2026-11-30','2026-12-31','2027-01-31'].map(d=>tx('Future',d,40)),
];
let result=predict(records,now);
assert(result.some(x=>x.name==='Rent'&&x.date==='2027-01-05'&&!x.income));
assert(result.some(x=>x.name==='Netflix'&&x.confidence==='Possible'));
assert(!result.some(x=>['Gym','Transfer','Old bill','Pending','Future'].includes(x.name)));
// Two ordinary deposits are insufficient; three establish a fortnightly pattern.
assert(!result.some(x=>x.name==='Payroll'));
records.push(tx('Payroll','2026-11-16',-1200,'Income','bank'));
result=predict(records,now);
assert.deepEqual(Array.from(result.filter(x=>x.name==='Payroll'),x=>x.date),['2027-01-11','2027-01-25']);
const monthEnd=['2026-10-31','2026-11-30','2026-12-31'].map(d=>tx('Phone bill',d,50,'Utilities'));
assert.equal(predict(monthEnd,new Date(2027,0,2))[0].date,'2027-02-28');
assert(!predict([tx('Netflix','2026-11-10',15,'Shopping','card'),tx('Netflix','2026-12-10',15,'Shopping','other')],now).length);
console.log('Recurring prediction checks passed.');
const semi=['2026-10-15','2026-10-30','2026-11-15','2026-11-30','2026-12-15'].map(d=>tx('Payroll semi',d,-2000,'Income','bank'));
assert.deepEqual(Array.from(predict(semi,now),p=>p.date),['2027-01-15','2027-01-30']);
const feb=[...semi,tx('Payroll semi','2026-12-30',-2000,'Income','bank'),tx('Payroll semi','2027-01-15',-2000,'Income','bank'),tx('Payroll semi','2027-01-30',-2000,'Income','bank')];
assert.deepEqual(Array.from(predict(feb,new Date(2027,0,31)),p=>p.date),['2027-02-15','2027-02-28']);
console.log('Twice-monthly payroll and February checks passed.');
const spectrum=[tx('Spectrum','2026-08-26',60,'Housing'),...['2026-09-26','2026-10-26','2026-11-27'].map(d=>tx('Spectrum',d,40,'Housing'))];
const spectrumPrediction=predict(spectrum,now).find(p=>p.name==='Spectrum');
assert(spectrumPrediction);
assert.equal(spectrumPrediction.amount,40);
assert.equal(spectrumPrediction.date,'2027-01-27');
const unstable=['2026-09-26','2026-10-26','2026-11-27'].map((d,i)=>tx('Unstable',d,[10,40,80][i],'Housing'));
assert.equal(predict(unstable,now).length,0);
console.log('Recent price change and unstable amount checks passed.');
const parking=[tx('Quik Park','2026-11-02',649,'Transportation'),tx('Quik Park','2026-12-02',649,'Transportation')];
const parkingPrediction=predict(parking,now).find(p=>p.name==='Quik Park');
assert(parkingPrediction);
assert.equal(parkingPrediction.date,'2027-01-02');
assert.equal(parkingPrediction.amount,649);
assert.equal(parkingPrediction.confidence,'Possible');
assert.equal(predict([tx('Store','2026-11-02',649),tx('Store','2026-12-02',600)],now).length,0);
assert.equal(predict([tx('Store','2026-11-02',649),tx('Store','2026-12-08',649)],now).length,0);
console.log('Two matching monthly charge checks passed.');
const parkingWithEarlierActivity=[tx('Quik Park','2026-09-10',30,'Transportation'),...parking];
assert.equal(predict(parkingWithEarlierActivity,now).find(p=>p.name==='Quik Park')?.amount,649);
const parkingPriceChanged=[tx('Quik Park','2026-10-02',30,'Transportation'),...parking];
assert.equal(predict(parkingPriceChanged,now).find(p=>p.name==='Quik Park')?.amount,649);
assert.equal(predict([...parking,tx('Quik Park','2026-12-14',80,'Transportation')],now).length,0);
console.log('Recent consistent patterns survive older unrelated activity.');
