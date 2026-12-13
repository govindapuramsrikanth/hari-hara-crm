import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import type {Quote} from "./crm-model";
import {documentData} from "./quote-document";

// Use selectable text for Latin copy and the browser's shaping engine for Indic scripts.
export async function downloadQuote(q:Quote) {
  const doc=await PDFDocument.create();
  const info=documentData(q);
  const regular=await doc.embedFont(StandardFonts.Helvetica);
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(info.number+" · "+info.title);
  const green=rgb(.09,.32,.23),ink=rgb(.12,.18,.15),muted=rgb(.29,.37,.33);
  let page=doc.addPage([595,842]), y=800;
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d")!;
  await document.fonts.load('14px "Noto Telugu"',"తెలుగు");
  await document.fonts.ready;
  function lines(value:string,width:number,size:number,strong=false) {
    const result:string[]=[];
    const font=strong?bold:regular;
    ctx.font=(strong?"bold ":"")+size+'px Arial, "Noto Telugu", sans-serif';
    function measure(text:string) {
      try {return font.widthOfTextAtSize(text,size);}
      catch {return ctx.measureText(text).width;}
    }
    for (const paragraph of value.replaceAll("₹","INR ").split(/\r?\n/)) {
      let line="";
      for(const word of paragraph.split(/\s+/)) {
        const candidate=line?line+" "+word:word;
        if(measure(candidate)<=width) {line=candidate;continue;}
        if(line) result.push(line);
        line="";
        for(const {segment} of new Intl.Segmenter().segment(word)) {
          if(line && measure(line+segment)>width) {result.push(line);line="";}
          line+=segment;
        }
      }
      result.push(line);
    }
    return result;
  }
  async function draw(text:string,x:number,size:number,strong=false,color=ink) {
    if(!text) return;
    const font=strong?bold:regular;
    try {font.encodeText(text);}
    catch {
      const style=(strong?"bold ":"")+size+'px Arial, "Noto Telugu", sans-serif';
      ctx.font=style;
      const width=Math.ceil(ctx.measureText(text).width)+5;
      const height=size*2;
      canvas.width=width*3; canvas.height=height*3;
      ctx.scale(3,3);ctx.font=style;ctx.fillStyle="#18392c";ctx.fillText(text,1,size*1.3);
      const image=await doc.embedPng(canvas.toDataURL("image/png"));
      page.drawImage(image,{x,y:y-size*.7,width,height});
      return;
    }
    page.drawText(text,{x,y,size,font,color});
  }
  const logo=q.snapshot?.logo;
  const mark=logo ? await (logo.startsWith("data:image/png")?doc.embedPng(logo):doc.embedJpg(logo)) : null;
  async function header() {
    y=799;
    if(mark) page.drawImage(mark,{x:515,y:797,...mark.scaleToFit(34,32)});
    for(const line of lines(info.seller,380,16,true)){await draw(line,40,16,true,green);y-=22;}
    await draw(info.title,40,11,true);
    await draw(info.number,438,11,true,green);
    y-=17;
    await draw(info.status,40,10,true,rgb(.58,.23,.08));await draw(info.date,438,10);
    y-=12;
    page.drawRectangle({x:40,y,width:515,height:2,color:green});
    y-=22;
  }
  async function room(height:number) {
    if(y-height>=48) return;
    page=doc.addPage([595,842]);await header();
  }
  await header();
  for(const section of info.sections) {
    const heading=lines(section.title,495,12,true);
    await room(heading.length*17+Math.min(10,section.rows.length)*18+15);
    for(const line of heading){
      page.drawRectangle({x:40,y:y-5,width:515,height:18,color:rgb(.9,.95,.92)});
      await draw(line,48,12,true,green);y-=17;
    }
    y-=5;
    for(const [label,value] of section.rows) {
      const total=label.startsWith("Total");
      const left=lines(label,174,10,total),right=lines(value,311,10,total);
      for(let i=0;i<Math.max(left.length,right.length);i++){
        await room(17);
        await draw(left[i],48,10,total,muted);
        await draw(right[i],232,10,total,total?green:ink);
        y-=16;
      }
    }
    y-=9;
  }
  doc.getPages().forEach((p,i)=>p.drawText(info.number+"    /    "+(i+1)+" of "+doc.getPageCount(),{x:40,y:25,font:regular,size:9,color:muted}));
  const bytes=await doc.save();
  const href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));
  const a=document.createElement("a");
  a.href=href;a.download=info.number+".pdf";a.click();
  setTimeout(()=>URL.revokeObjectURL(href),60000);
}
