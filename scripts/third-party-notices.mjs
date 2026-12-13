import { realpath, readFile, readdir, stat, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, relative, isAbsolute, join } from 'node:path';
import { createHash } from 'node:crypto';

const digest = text => createHash('sha256').update(text).digest('hex');
const licenseName = /^(?:licen[sc]e|copying|notice|ofl)(?:[._ -]|$)/i;
const isInside = (root, path) => { const value = relative(root,path); return value === '' || (!value.startsWith('..') && !isAbsolute(value)); };
const exists = async path => { try { return await stat(path); } catch(error) { if(error.code==='ENOENT') return null; throw error; } };
const repository = value => typeof value === 'string' ? value : value?.url || '';
const hasPackageNotice = files => files.some(file=>!/^tests?\//i.test(file.name));
export async function noticeFiles(directory) {
  const files = [];
  async function walk(current, depth) {
    for (const entry of await readdir(current,{withFileTypes:true})) {
      if (entry.isSymbolicLink() || ['node_modules','.git'].includes(entry.name)) continue;
      const path = join(current,entry.name);
      if (entry.isDirectory() && depth<4) await walk(path,depth+1);
      else if (entry.isFile() && licenseName.test(entry.name)) {
        if ((await stat(path)).size>2_000_000) throw new Error(`Oversized licence file: ${entry.name}`);
        const text = await readFile(path,'utf8');
        if(text.trim()) files.push({name:relative(directory,path).replaceAll('\\','/'),sha256:digest(text),text});
      }
    }
  }
  await walk(directory,0);
  return files.sort((a,b)=>a.name.localeCompare(b.name));
}

export async function collectNotices({ workspace, moduleIds, scope, extraPackages=[] }) {
  workspace=resolve(workspace);
  const roots=[workspace];
  const cachePath=resolve(workspace,'legal/reviewed-upstream-notices.json');
  const cache=await exists(cachePath)?JSON.parse(await readFile(cachePath,'utf8')):{packages:{},texts:{}};
  const locks=new Map();
  for(const root of roots) locks.set(root,JSON.parse(await readFile(resolve(root,'package-lock.json'),'utf8')));
  const packages=new Map(); const queue=[]; const excluded=[];
  async function add(directory) {
    directory=resolve(directory);
    if(packages.has(directory))return;
    if(!isInside(workspace,directory))throw new Error('A dependency resolved outside the reviewed workspace.');
    const manifest=JSON.parse(await readFile(join(directory,'package.json'),'utf8'));
    const root=roots.find(root=>isInside(join(root,'node_modules'),directory));
    if(!root || !manifest.name || !manifest.version)throw new Error(`Unrecognized bundled dependency manifest: ${relative(workspace,directory)}`);
    const path=relative(root,directory).replaceAll('\\','/');
    if(locks.get(root).packages[path]?.version!==manifest.version)throw new Error(`Dependency lock mismatch: ${manifest.name}`);
    const value={name:manifest.name,version:manifest.version,license:manifest.license||null,repository:repository(manifest.repository),directory,manifest};
    packages.set(directory,value);queue.push(value);
  }
  async function owner(id) {
    if(!id.includes('node_modules/'))return;
    id=id.replace(/^\0/,'').split('?')[0];
    if(!isAbsolute(id))return;
    let current=dirname(id);
    while(isInside(workspace,current) && current!==workspace) {
      const path=join(current,'package.json');
      if(await exists(path)) {
        const value=JSON.parse(await readFile(path,'utf8'));
        if(value.name&&value.version){await add(current);return;}
      }
      current=dirname(current);
    }
    throw new Error('Could not identify a bundled dependency owner.');
  }
  async function dependency(name,from) {
    if(!/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name))throw new Error('Unexpected dependency name.');
    let current=from;
    while(isInside(workspace,current)) {
      const directory=join(current,'node_modules',name);
      if(await exists(join(directory,'package.json'))){
        const manifest=JSON.parse(await readFile(join(directory,'package.json'),'utf8'));
        if(name==='https' && manifest.version==='1.0.0' && (await readdir(directory)).join('|')==='package.json') {
          excluded.push({name,version:manifest.version,reason:'Declared Node built-in placeholder contains no code or other distributed files.'});return;
        }
        await add(directory);return;
      }
      if(current===workspace)break;
      current=dirname(current);
    }
    throw new Error(`Required notice dependency is not installed: ${name}`);
  }
  for(const id of moduleIds)await owner(id.replaceAll('\\','/'));
  for(const extra of extraPackages)await dependency(extra,roots[0]);
  // Include declared runtime dependencies as well: some vendors publish prebuilt bundles.
  for(let index=0;index<queue.length;index++) {
    if(index>1500)throw new Error('Unexpectedly large notice dependency graph.');
    const pkg=queue[index];
    for(const name of Object.keys(pkg.manifest.dependencies||{}))await dependency(name,pkg.directory);
  }
  const records=[];const missing=[];
  for(const pkg of packages.values()) {
    let files=await noticeFiles(pkg.directory);
    if(!hasPackageNotice(files)) {
      const reviewed=cache.packages[`${pkg.name}@${pkg.version}`];
      if(reviewed && reviewed.repository===pkg.repository && JSON.stringify(reviewed.license)===JSON.stringify(pkg.license)
        && hasPackageNotice(reviewed.files)) {
        files=reviewed.files.map(file=>{
          const text=cache.texts[file.sha256];
          if(!text||digest(text)!==file.sha256)throw new Error(`Reviewed notice checksum failed: ${pkg.name}`);
          return {...file,text};
        });
      }
    }
    const record={name:pkg.name,version:pkg.version,license:pkg.license,repository:pkg.repository,files};
    const qualification=cache.packages[`${pkg.name}@${pkg.version}`]?.note;
    if(qualification)record.noticeQualification=qualification;
    if(pkg.license==='MPL-2.0') {
      if(!pkg.name.startsWith('@blocknote/')||pkg.version!=='0.57.0') throw new Error(`A new MPL source offer needs review: ${pkg.name}`);
      record.sourceOffer='https://github.com/TypeCellOS/BlockNote/tree/v0.57.0';
    }
    if(!hasPackageNotice(files))missing.push({name:pkg.name,version:pkg.version,license:pkg.license,repository:pkg.repository});
    records.push(record);
  }
  records.sort((a,b)=>`${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`));
  if(scope==='editor-candidate') {
    const font=cache.packages['asset:inter@3.019'];
    if(!font)missing.push({name:'asset:inter',version:'3.019',license:'OFL-1.1',repository:'https://github.com/rsms/inter'});
    else records.push({name:'Inter webfont',version:'3.019',license:'OFL-1.1',repository:font.repository,files:font.files.map(file=>{
      const text=cache.texts[file.sha256];if(!text||digest(text)!==file.sha256)throw new Error('Inter notice checksum failed.');return {...file,text};
    })});
  }
  // Deduplicate identical installations, never distinct versions or different notices.
  const unique=[...new Map(records.map(value=>[JSON.stringify(value),value])).values()];
  return {scope,packages:unique,missing,excluded};
}

export function renderNotices(report) {
  const lines=['UHPAB Research Assistant - Third-Party Software Notices','',
    `Build scope: ${report.scope}`,
    'This covers bundled packages and their declared runtime dependencies, not ownership of student documents.',
    'Optional native packages that are not bundled and development-only tooling are not included.',
    'Upstream licence texts and notices below retain their original terms.',
    'Source offers for MPL-covered libraries apply to those libraries, not to this entire application.',''];
  const texts=new Map();
  for(const pkg of report.packages) {
    lines.push(`${pkg.name}@${pkg.version}`,`Declared licence: ${typeof pkg.license==='string'?pkg.license:JSON.stringify(pkg.license)}`);
    if(pkg.repository)lines.push(`Upstream: ${pkg.repository}`);
    if(pkg.noticeQualification)lines.push(`Notice qualification: ${pkg.noticeQualification}`);
    if(pkg.sourceOffer)lines.push(`MPL source code: ${pkg.sourceOffer}`,'No changes to these MPL-covered package files are made by this application.');
    for(const file of pkg.files) {
      lines.push(`Notice: ${file.name} [${file.sha256}]${file.url?` - ${file.url}`:''}`);
      texts.set(file.sha256,file.text);
    }
    lines.push('');
  }
  lines.push('==================== ORIGINAL NOTICE TEXTS ====================','');
  for(const [sha,text] of texts)lines.push(`----- ${sha} -----`,text,'');
  return lines.join('\n');
}

export function noticeWorkerModules(context) {
  return {name:'research-worker-notice-modules',generateBundle(_options,bundle){
    for(const chunk of Object.values(bundle))if(chunk.type==='chunk')for(const id of Object.keys(chunk.modules))context.moduleIds.add(id);
  }};
}

export function thirdPartyNotices({workspace,scope,extraPackages=[],workers}) {
  let outputDirectory;
  return {
    name:'research-third-party-notices',
    buildStart(){workers?.moduleIds.clear();},
    configResolved(config){outputDirectory=resolve(config.root,config.build.outDir);},
    configureServer(server){
      server.middlewares.use(async(request,response,next)=>{
        if(request.url!=='/third-party-notices.txt')return next();
        try {const text=await readFile(join(outputDirectory,'third-party-notices.txt'),'utf8');response.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});response.end(text);}
        catch {response.writeHead(503,{'Content-Type':'text/plain; charset=utf-8'});response.end('Open-source notices are not available until this local preview has been built.');}
      });
    },
    transformIndexHtml(){return [{tag:'link',attrs:{rel:'license',href:'/third-party-notices.txt'},injectTo:'head'}];},
    async generateBundle(_options,bundle){
      const moduleIds=[...Object.values(bundle).filter(value=>value.type==='chunk').flatMap(chunk=>Object.keys(chunk.modules)),...(workers?.moduleIds||[])];
      const localModules=join(workspace,'node_modules').replaceAll('\\','/');
      const physicalModules=(await realpath(localModules)).replaceAll('\\','/');
      const canonicalIds=moduleIds.map(id=>id.replaceAll(physicalModules+'/',localModules+'/'));
      const report=await collectNotices({workspace,moduleIds:canonicalIds,scope,extraPackages});
      const directory=resolve(workspace,'output/phase1-notices');await mkdir(directory,{recursive:true});
      await writeFile(join(directory,`${scope}-inventory.json`),JSON.stringify(report,null,2)+'\n');
      if(report.missing.length)this.error(`Missing original licence notices: ${report.missing.map(value=>`${value.name}@${value.version}`).join(', ')}. Review output/phase1-notices; do not invent licence text.`);
      this.emitFile({type:'asset',fileName:'third-party-notices.txt',source:renderNotices(report)});
      this.emitFile({type:'asset',fileName:'third-party-notices.json',source:JSON.stringify(report,null,2)+'\n'});
    },
  };
}
