import {machines} from "./catalog";
import type {Settings} from "./pricing";

export const defaults:Settings={
  seller:"Hari Hara Sugarcane Machinery",address:"",phone:"",gstin:"",hsn:"",
  validity:"",warranty:"",delivery:"",advance:"",balance:"",service:"",
  demo:false,inclusive:true,rate:null,
  models:machines.map(({id,name,price})=>({id,name:id==="05hp"?"0.5 HP · Sugarcane juicer":name,price})),
};
