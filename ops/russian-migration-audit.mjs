#!/usr/bin/env node
import {readdir,readFile} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import ts from 'typescript';
const root=resolve(import.meta.dirname,'..');
const roots=['src','server','api','shared'];
const categories=['firebase','cloudinary','vk','externalMedia'];
const groups=Object.fromEntries(categories.map(k=>[k,new Set()]));
const stageModules=new Set(),legacyImports=new Set();
let scanned=0;
async function walk(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=resolve(dir,entry.name);
  if(entry.isDirectory())await walk(path);
  else if(entry.isFile()&&/\.(?:[cm]?js|tsx?)$/.test(entry.name)&&!entry.name.endsWith('.d.ts'))await inspect(path);
 }
}
function classify(value){
 if(/(?:^|\/)(?:@firebase|firebase(?:-admin|Auth)?)(?:\/|\.|$)/i.test(value))return 'firebase';
 if(/cloudinary/i.test(value))return 'cloudinary';
 if(/(?:@vkid|(?:^|\/)(?:nativeVk|iosVkCallback|vkAuth)(?:\.|\/|$))/i.test(value))return 'vk';
 if(/(?:unsplash|images\.pexels\.com|picsum\.photos)/i.test(value))return 'externalMedia';
 return null;
}
async function inspect(path){
 const name=relative(root,path).replaceAll('\\','/'),source=await readFile(path,'utf8');
 scanned++;
 const sf=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true);
 const add=(value,isImport)=>{
  const category=classify(value);if(!category)return;
  groups[category].add(name);
  if(isImport)legacyImports.add(name);
  if(name.startsWith('src/stage/'))stageModules.add(name);
 };
 function visit(n){
  if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteral(n.moduleSpecifier)){
   if(!n.importClause?.isTypeOnly&&!n.isTypeOnly)add(n.moduleSpecifier.text,true);
  }else if(ts.isCallExpression(n)&&n.arguments.length===1&&(n.expression.kind===ts.SyntaxKind.ImportKeyword||ts.isIdentifier(n.expression)&&n.expression.text==='require')&&ts.isStringLiteral(n.arguments[0]))add(n.arguments[0].text,true);
  else if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)){
   if(/^https?:\/\//i.test(n.text))add(n.text,false);
  }
  ts.forEachChild(n,visit);
 }
 visit(sf);
}
for(const name of roots)await walk(resolve(root,name));
for(const file of ['server.js'])await inspect(resolve(root,file));
const dependencies=Object.fromEntries(categories.map(k=>[k,{count:groups[k].size,files:[...groups[k]].sort()}]));
console.log(JSON.stringify({scanned,dependencies,filesWithRecognizedImports:legacyImports.size,directStageReferences:[...stageModules].sort(),limitations:['Static literal imports and URL strings only; not a transitive graph or network trace.','Firebase Admin may be used for intended FCM delivery, not necessarily Auth or Firestore.','Presence does not prove execution; absence does not prove isolation.']},null,2));
