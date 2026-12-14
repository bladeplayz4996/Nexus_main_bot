export const loveThemes={rose:['#502942','#d06a80'],aurora:['#143b42','#45ad9d'],cosmic:['#352c67','#8e7ad1'],sunset:['#633731','#e0aa6c'],midnight:['#151f3b','#536584']};
export const lovePeriods=['never','daily','weekly','monthly'];
export function lovePeriod(period,now=new Date()){const d=new Date(now);if(period==='daily')return d.toISOString().slice(0,10);if(period==='weekly'){d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)}if(period==='monthly')return d.toISOString().slice(0,7);return 'permanent'}
export function scoreKey(g,a,b,period,now){return [g,...[a,b].sort(),lovePeriod(period,now)].join(':')}
