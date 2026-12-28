import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
export function loadUiLocale(locale = 'zh') {
  const base = new URL('../../i18n/', import.meta.url);
  const source = readFileSync(new URL('runtime.ts', base), 'utf8');
  const js = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const context = vm.createContext({exports:{},URL,URLSearchParams,location:new URL(`https://megax.test/console/?lang=${locale}`),document:{documentElement:{}},navigator:{languages:[locale]},localStorage:{getItem:()=>null},require:name=>JSON.parse(readFileSync(new URL(name,base),'utf8'))});
  vm.runInContext(js,context);
  return context.exports;
}
