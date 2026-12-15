export function sparkPath(points:readonly number[]):string {
  const values=points.filter(v=>Number.isFinite(v)&&v>0).slice(-24);
  if(values.length<2)return "";
  const lower=Math.min(...values),range=Math.max(...values)-lower;
  return values.map((p,i)=>(i?"L":"M")+(2+i*80/(values.length-1)).toFixed(2)+" "+(range?25-(p-lower)*22/range:14).toFixed(2)).join("");
}
