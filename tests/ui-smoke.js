import { preview } from 'vite';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(existsSync);
if (!chrome) throw new Error('Informe CHROME_PATH para executar o teste de interface.');
const profile = await mkdtemp(join(tmpdir(),'ficha-ui-smoke-'));
const server = await preview({preview:{host:'127.0.0.1',port:4178,strictPort:true}});
try {
  const {stdout} = await promisify(execFile)(chrome,[
    '--headless','--disable-gpu','--no-first-run','--no-default-browser-check',
    '--user-data-dir='+profile,'--dump-dom','http://127.0.0.1:4178/'
  ],{timeout:30000,maxBuffer:5_000_000,windowsHide:true});
  assert.match(stdout,/<h1>Ficha de personagem<\/h1>/);
  assert.match(stdout,/Ataques e testes/);
  assert.match(stdout,/Histórico de combate/);
  assert.match(stdout,/Equipamentos e habilidades/);
  assert.doesNotMatch(stdout,/Ordem de combate|Bestiário local|Economia de ações/);
  console.log('Interface carregada no navegador.');
} finally {
  await new Promise(resolve => server.httpServer.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
