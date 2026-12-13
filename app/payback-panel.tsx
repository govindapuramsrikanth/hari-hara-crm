import {useState} from "react";
import {estimate} from "./payback";
const fields=["Total investment (INR)","Glasses sold per day","Price per glass (INR)","Cost per glass (INR)","Daily fixed costs (INR)"];
export function Payback(){
  const [values,setValues]=useState(()=>fields.map(()=>""));
  const result=estimate(values);
  return <details className="payback">
    <summary>Estimate buyer payback</summary>
    <p>Include the final machine price and setup costs. Count cane and cups per glass, then rent and wages per day.</p>
    <div>{fields.map((label,index)=><label key={label}>{label}
      <input inputMode={index===1?"numeric":"decimal"} maxLength={11} value={values[index]}
        onChange={e=>setValues(values.map((v,i)=>i===index?e.target.value:v))}/>
    </label>)}</div>
    <output aria-live="polite">{result?
      <>Daily surplus {new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(result.daily/100)}. {result.days?`Estimated payback in ${result.days.toLocaleString("en-IN")} selling days.`:"No payback at these sales and costs."}</>:
      "Enter all five amounts. Use whole glasses, positive sales and investment, and zero for any unused cost."}</output>
    <small>Assumes steady sales and costs. This estimate stays on this screen and is excluded from quotations.</small>
  </details>;
}
