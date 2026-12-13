import {pbkdf2Sync,randomBytes,randomUUID} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {z} from "zod";

const email=z.string().trim().toLowerCase().email().max(200).parse(process.argv[2]);
const password=randomBytes(24).toString("hex");
const salt=randomBytes(32).toString("hex");
const digest=pbkdf2Sync(password,salt,100000,32,"sha256").toString("hex");
const sql=`INSERT INTO accounts (id,workspace,email,role,salt,digest)
SELECT 'primary-owner','${randomUUID()}','${email.replaceAll("'","''")}','owner','${salt}','${digest}'
WHERE NOT EXISTS (SELECT 1 FROM accounts);`;
mkdirSync(".wrangler",{recursive:true});
const path=".wrangler/owner-"+randomUUID()+".sql";
writeFileSync(path,sql,{flag:"wx",mode:0o600});
console.log("Private SQL file",path);
console.log("Save your owner password now",password);
