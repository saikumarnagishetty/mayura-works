/**
 * Copies the Basis texture decoder from three.js and takes out the two places where it builds
 * functions from text. The site's security policy blocks those in production, and then the
 * peacock's textures never load. The replacements do the same work with ordinary functions.
 *   node scripts/assets/basis-decoder.mjs
 */
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";

const from = "node_modules/three/examples/jsm/libs/basis";
const to = "public/decoders/ktx2";

/** Replaces everything from `start` up to `end`, and stops if three.js has changed the code. */
function swap(code, start, end, next) {
  const a = code.indexOf(start), b = code.indexOf(end, a);
  if (a < 0 || b < 0 || code.indexOf(start, a + 1) >= 0) throw new Error(`The decoder has changed: check "${start}"`);
  return code.slice(0, a) + next + code.slice(b);
}

let code = await readFile(`${from}/basis_transcoder.js`, "utf8");

code = swap(code, "let[args,invokerFnBody]=createJsInvoker(", "return createNamedFunction(humanName,invokerFn)}", `
var first=isClassMethodFunc?1:2;
var invokerFn=function(...given){
  if(given.length!==argCount-2){throwBindingError("function "+humanName+" called with "+given.length+" arguments, expected "+(argCount-2))}
  var destructors=needsDestructorStack?[]:null;
  var wired=[];
  if(isClassMethodFunc){wired.push(argTypes[1]["toWireType"](destructors,this))}
  for(var i=0;i<argCount-2;++i){wired.push(argTypes[i+2]["toWireType"](destructors,given[i]))}
  var rv=cppInvokerFunc(cppTargetFunc,...wired);
  if(needsDestructorStack){runDestructors(destructors)}
  else{for(var i=first;i<argCount;++i){if(argTypes[i].destructorFunction!==null){argTypes[i].destructorFunction(wired[i-first])}}}
  if(returns){return argTypes[0]["fromWireType"](rv)}
};
`);

code = swap(code, "var functionBody=`return function (obj, func, destructorsRef, args) {", "var functionName=`methodCaller<", `
var invokerFunction=function(obj,func,destructorsRef,args){
  var values=[],offset=0;
  for(var i=0;i<argCount;++i){values.push(types[i].readValueFromPointer(args+offset));offset+=types[i]["argPackAdvance"]}
  var rv=kind===1?new func(...values):kind===0?func.call(obj,...values):func.call(...values);
  if(!retType.isVoid){return emval_returnValue(retType,destructorsRef,rv)}
};
`);

// nothing uses these any more
code = swap(code, "function newFunc(", "function createJsInvoker(", "");
code = swap(code, "function createJsInvoker(", "function craftInvokerFunction(", "");
if (/newFunc|new Function|\beval\(/.test(code)) throw new Error("The decoder still builds functions from text");

await mkdir(to, { recursive: true });
await writeFile(`${to}/basis_transcoder.js`, `/* Basis Universal transcoder, Apache License 2.0. Changed for MAYURA WORKS by scripts/assets/basis-decoder.mjs: it no longer builds functions from text. */\n${code}`);
await copyFile(`${from}/basis_transcoder.wasm`, `${to}/basis_transcoder.wasm`);
console.log(`Decoder written to ${to}`);