import {occupantBundlePlugin} from './scripts/occupant-bundle.js';
import {defineConfig} from 'vite';
import {execFileSync} from 'node:child_process';

function buildIdentity() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return {revision:process.env.VERCEL_GIT_COMMIT_SHA,dirty:false};
  }
  const git = (...args) => execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  try {
    return {revision:git('rev-parse','HEAD'),dirty:!!git('status','--porcelain')};
  } catch {
    // GitHub ZIP downloads have no Git metadata.
    return {revision:'unknown',dirty:null};
  }
}

export default defineConfig({
  plugins:[occupantBundlePlugin()],
  define:{__CAMPUS_BUILD__:JSON.stringify(buildIdentity())},
  root:'viewer',
  base:'./',
  publicDir:'../public',
  build:{outDir:'../dist',emptyOutDir:true,chunkSizeWarningLimit:1800},
  server:{host:'0.0.0.0'}
});
