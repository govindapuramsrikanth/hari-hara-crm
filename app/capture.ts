export function normalizePhone(value: string) {
  return value.trim().replace(/[\s()-]/g, "").replace(/^(?:\+91|91|0)(?=[6-9]\d{9}$)/, "");
}

export type Candidate = {
  name: string; phone: string; source: string; location: string;
  language: string; notes: string; interest: string;
};

function blank(): Candidate {
  return {name:"", phone:"", source:"", location:"", language:"English", notes:"", interest:""};
}

const aliases: Record<string, keyof Candidate> = {
  name:"name", customername:"name", contactperson:"name", buyername:"name", leadname:"name",
  phone:"phone", mobile:"phone", mobilenumber:"phone", phoneno:"phone", mobileno:"phone",
  phonenumber:"phone", contactnumber:"phone", contact:"phone", contactno:"phone",
  city:"location", location:"location", area:"location", source:"source", leadsource:"source",
  language:"language", preferredlanguage:"language", notes:"notes", note:"notes", requirement:"notes",
  enquiry:"notes", product:"interest", interest:"interest", productinterest:"interest", machine:"interest",
};
function field(label: string) {
  const key = label.toLowerCase().replace(/[\s_.-]/g,"");
  return Object.hasOwn(aliases,key) ? aliases[key] : undefined;
}

// Keep quoted commas, doubled quotes and newlines. Never guess column boundaries.
function parseCSV(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false, closed = false;
  const input = text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n") + "\n";
  for (let i=0; i<input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (input[i+1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === "," || c === "\n") {
      row.push(cell.trim());
      cell = ""; closed = false;
      if (c === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (c === '"' && !cell.trim() && !closed) {
      cell = ""; quoted = true;
    } else if (closed && !c.trim()) continue;
    else if (closed || c === '"') throw Error("Unexpected quote near record " + (rows.length+1));
    else cell += c;
  }
  if (quoted) throw Error("Unclosed quoted CSV field. Check the file and try again.");
  return rows;
}

export function csvLeads(text: string) {
  const [header, ...rows] = parseCSV(text);
  if (!header || !rows.length) throw Error("Include a header and at least one lead.");
  const keys = header.map(field);
  const known = keys.filter(Boolean);
  if (!known.length || new Set(known).size !== known.length)
    throw Error("Use unique columns such as name, phone and source. See the sample CSV.");
  return rows.map(cells => {
    const lead = blank();
    cells.forEach((value,i) => {
      const key = keys[i];
      if (key && value) lead[key] = value;
    });
    if (cells.length > header.length) throw Error("Extra CSV columns. Quote values that contain commas.");
    return lead;
  });
}

export function pastedLeads(text: string) {
  const result: Candidate[] = [];
  let lead = {...blank(), source:"Justdial"};
  function finish() {
    if (lead.name || lead.phone || lead.location || lead.notes || lead.interest) result.push(lead);
    lead = {...blank(), source:"Justdial"};
  }
  const lines = text.replace(/(?<!customer)(?<!lead)(?<!buyer)(?<!preferred)[,; \t]+(?=(?:customer name|name|mobile(?: no\.?| number)?|phone(?: no\.?| number)?|city|location|source|language|product|requirement|notes)\s*[:=])/gi,"\n");
  for (const line of lines.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)) {
    if (/^(?:new )?justdial(?: lead| enquiry)?$|^-{3,}$/i.test(line)) { finish(); continue; }
    const match = line.match(/^([^:=]{1,30}?)\s*(?:[:=]|\s-\s)\s*(.*)$/);
    const key = match && field(match[1]);
    if (match && key) {
      if ((key === "name" || key === "phone") && lead[key]) finish();
      lead[key] = match[2].trim();
      continue;
    }
    const number = line.match(/(?<!\d)(?:(?:\+?91|0)[ ()-]*)?[6-9](?:[ ()-]*\d){9}(?!\d)/);
    if (number) {
      if (lead.phone) finish();
      lead.phone = number[0];
      const prefix = line.slice(0,number.index).replace(/[\s,:|-]+$/,"");
      if (!lead.name && prefix) lead.name = prefix;
      const rest = line.replace(number[0],"").replace(lead.name,"").replace(/^[\s,:|-]+/,"");
      if (rest) lead.notes = [lead.notes,rest].filter(Boolean).join("\n");
    } else if (!lead.name && !match && !lead.phone) lead.name = line;
    else lead.notes = [lead.notes,line].filter(Boolean).join("\n");
  }
  finish();
  return result;
}

export function invalidReason(row: Candidate, sources: readonly string[], languages: readonly string[]) {
  if (!row.name.trim()) return "Missing name";
  if (row.name.trim().length > 100) return "Name exceeds 100 characters";
  if (!row.phone.trim()) return "Missing phone";
  if (row.phone.trim().length > 32 || !/^[6-9]\d{9}$/.test(normalizePhone(row.phone))) return "Invalid Indian mobile number";
  if (!row.source) return "Missing source";
  if (!sources.includes(row.source)) return "Choose a supported source";
  if (!languages.includes(row.language)) return "Choose a preferred language";
  if (row.location.length > 160) return "City exceeds 160 characters";
  if (row.notes.length > 1500) return "Notes exceed 1,500 characters";
  return "";
}
