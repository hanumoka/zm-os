import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile,mkdtemp,rm,readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { crc32,deflateSync } from 'node:zlib';
import pg from 'pg';
import { createZip } from '@zm/cli';
import { GAME_BUNDLE_LIMITS,GAME_IMAGE_LIMITS,type GameImageView,type GamePageItemsView,type PublicGameSummary,type PublicGameView,type ScreenshotLimitSettingView,type UserView } from '@zm/platform-contracts';
import { Database } from '../src/db.js';
import { workOnce } from '../src/worker.js';
import { secret } from '../src/common.js';
import { detectImage } from '../src/game-images.js';
import type { Config } from '../src/config.js';

interface Result {status:number;data:Record<string,unknown>;headers:Headers;bytes:Buffer;}
class Client {
  cookie='';csrf='';
  constructor(readonly base:string){}
  async call(path:string,method='GET',body?:unknown,contentType?:string):Promise<Result>{
    const raw=Buffer.isBuffer(body);
    const response=await fetch(this.base+path,{method,headers:{...(this.cookie?{cookie:this.cookie}:{}),...(this.csrf?{'x-csrf-token':this.csrf}:{}),...(body!==undefined?{'content-type':contentType??(raw?'application/zip':'application/json')}:{})},body:body===undefined?undefined:raw?new Uint8Array(body):JSON.stringify(body),redirect:'manual'});
    for(const cookie of response.headers.getSetCookie())if(cookie.startsWith('zm_session='))this.cookie=cookie.split(';')[0]!;
    const bytes=Buffer.from(await response.arrayBuffer());
    let data:Record<string,unknown>={};try{data=JSON.parse(bytes.toString('utf8')) as Record<string,unknown>;}catch{/* Image bodies are not JSON. */}
    return {status:response.status,data,headers:response.headers,bytes};
  }
  async ok<T=Record<string,unknown>>(path:string,method='GET',body?:unknown):Promise<T>{const result=await this.call(path,method,body);assert.equal(result.status,200,`${method} ${path}: ${JSON.stringify(result.data)}`);return result.data as T;}
  async login(subject:'owner'|'alice'|'bob'):Promise<UserView>{await this.ok('/test/login','POST',{subject,provider:'google',ageConfirmed:true});const user=await this.ok<UserView>('/me');this.csrf=user.csrf;return user;}
  image(appId:string,kind:'cover'|'screenshot',data:Buffer,type='image/png',rights=true):Promise<Result>{
    return this.call(`/developer/apps/${appId}/images?kind=${kind}${rights?'&rightsConfirmed=true':''}`,'POST',data,type);
  }
}
/** A real, decodable PNG of the given size (grey pixels). */
function png(width:number,height:number):Buffer{
  const chunk=(type:string,data:Buffer):Buffer=>{const head=Buffer.alloc(8);head.writeUInt32BE(data.length,0);head.write(type,4,'latin1');const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4),data])),0);return Buffer.concat([head,data,crc]);};
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=0;
  const rows=Buffer.alloc((width+1)*height,0x80);for(let y=0;y<height;y++)rows[y*(width+1)]=0;
  return Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
/** JPEG header up to its frame size (APP0 then SOF0); the server reads the header only. */
function jpeg(width:number,height:number):Buffer{
  const app0=Buffer.from([0xff,0xe0,0x00,0x10,0x4a,0x46,0x49,0x46,0x00,0x01,0x01,0x00,0x00,0x01,0x00,0x01,0x00,0x00]);
  const sof=Buffer.from([0xff,0xc0,0x00,0x11,0x08,0,0,0,0,0x03,0x01,0x11,0x00,0x02,0x11,0x01,0x03,0x11,0x01]);sof.writeUInt16BE(height,5);sof.writeUInt16BE(width,7);
  return Buffer.concat([Buffer.from([0xff,0xd8]),app0,sof,Buffer.from([0xff,0xd9])]);
}
/** 1x1 lossless WebP. */
const webp=Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==','base64');

test('게임 소개 항목: 대표 이미지·스크린샷·조작법·업데이트 내용 (DEC-0268, 모의 로그인, 별도 DB)',{timeout:180000},async t=>{
  const local:Record<string,string>=JSON.parse(await readFile(new URL('../../../.trial/config.json',import.meta.url),'utf8'));
  const admin=new pg.Pool({connectionString:local.DATABASE_URL});
  const name=`zmpagetest_${randomBytes(6).toString('hex')}`;
  await admin.query(`CREATE DATABASE ${name}`);
  const url=new URL(local.DATABASE_URL!);url.pathname='/'+name;
  const files=await mkdtemp(join(tmpdir(),'zm-os-game-page-'));
  const cfg:Config={databaseUrl:url.toString(),files,port:14440,assetPort:14441,webOrigin:'http://localhost:4300',assetOrigin:'http://127.0.0.1:14441',testAuth:true,sessionSeconds:3600,codeSeconds:60,statusSeconds:86400,assetSecret:secret(),gameLimits:GAME_BUNDLE_LIMITS};
  const db=new Database(cfg.databaseUrl);await db.migrate();
  const child=spawn(process.execPath,['--import','tsx','src/main.ts'],{cwd:new URL('..',import.meta.url),env:{...process.env,ZM_MODE:'local-test',ZM_TEST_AUTH:'1',DATABASE_URL:cfg.databaseUrl,ZM_FILES:files,PORT:String(cfg.port),ASSET_PORT:String(cfg.assetPort),WEB_ORIGIN:cfg.webOrigin,ASSET_ORIGIN:cfg.assetOrigin,ZM_ASSET_SECRET:cfg.assetSecret,GOOGLE_CLIENT_ID:'test-only-'+secret(),GOOGLE_CLIENT_SECRET:secret(),GITHUB_CLIENT_ID:'test-only-'+secret(),GITHUB_CLIENT_SECRET:secret()},stdio:['ignore','pipe','pipe'],windowsHide:true});
  let logs='';child.stdout.on('data',b=>{logs+=String(b);});child.stderr.on('data',b=>{logs+=String(b);});
  const base=`http://127.0.0.1:${cfg.port}/v1`,guest=new Client(base),owner=new Client(base),alice=new Client(base),bob=new Client(base);
  try{
    let ready=false;for(let n=0;n<60;n++){try{if((await guest.call('/health')).status===200){ready=true;break;}}catch{/* The owned HTTP process is still starting. */}await new Promise(r=>setTimeout(r,200));}assert.ok(ready,logs);
    await owner.login('owner');await alice.login('alice');await bob.login('bob');
    const revision=async(id:string):Promise<number>=>(await db.pool.query<{revision:number}>('SELECT revision FROM apps WHERE id=$1',[id])).rows[0]!.revision;
    async function version(id:string,updateNotes?:string):Promise<string>{
      const ticket=await alice.ok<{uploadId:string}>(`/developer/apps/${id}/version-uploads`,'POST',{description:'소개 항목 시험',rightsConfirmed:true,noPaymentsOrAdsConfirmed:true,...(updateNotes===undefined?{}:{updateNotes})});
      const uploaded=await alice.ok<{id:string;updateNotes:string}>(`/developer/apps/${id}/version-uploads/${ticket.uploadId}`,'PUT',await createZip([{path:'index.html',data:Buffer.from('<!doctype html><title>소개</title>')}]));
      assert.equal(uploaded.updateNotes,updateNotes??'');
      while(await workOnce(db,cfg)){/* Run the bundle check. */}
      return uploaded.id;
    }
    const game=await alice.ok<{id:string}>('/developer/apps','POST',{name:'소개 항목 게임',creatorName:'앨리스',controls:'방향키로 움직이고 스페이스로 뛴다'});
    const imageDir=join(files,'game-images',game.id);
    const cover=png(64,36),shot=png(32,24);
    let coverImage:GameImageView;const shots:GameImageView[]=[];

    await t.test('파일 내용으로 PNG·JPEG·WebP만 판별하고 SVG·GIF·잘린 파일은 아님',()=>{
      assert.deepEqual(detectImage(png(3,2)),{type:'image/png',width:3,height:2});
      assert.deepEqual(detectImage(jpeg(640,480)),{type:'image/jpeg',width:640,height:480});
      assert.deepEqual(detectImage(webp),{type:'image/webp',width:1,height:1});
      assert.equal(detectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')),null);
      assert.equal(detectImage(Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;','latin1')),null);
      assert.equal(detectImage(png(3,2).subarray(0,20)),null);
      assert.equal(detectImage(Buffer.from([0xff,0xd8,0xff,0xd9])),null);
    });
    await t.test('소유자가 대표 이미지·스크린샷을 올림: 형식·크기·권리 확인을 서버가 검사',async()=>{
      // DEC-0265 read conservatively: every image upload carries the rights confirmation.
      const noRights=await alice.image(game.id,'cover',cover,'image/png',false);assert.equal(noRights.status,400);assert.equal(noRights.data.code,'RIGHTS_CONFIRMATION_REQUIRED');
      const svg=await alice.image(game.id,'cover',Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),'image/svg+xml');assert.equal(svg.status,415);
      // A declared PNG whose content is SVG or HTML is refused by the signature check.
      const disguised=await alice.image(game.id,'cover',Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'));assert.equal(disguised.status,415);assert.equal(disguised.data.code,'IMAGE_TYPE_UNSUPPORTED');
      const gif=await alice.image(game.id,'cover',Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;','latin1'));assert.equal(gif.status,415);
      const large=await alice.image(game.id,'cover',Buffer.concat([cover,Buffer.alloc(GAME_IMAGE_LIMITS.bytes)]));assert.equal(large.status,413);assert.equal(large.data.code,'IMAGE_TOO_LARGE');
      const wide=await alice.image(game.id,'cover',png(GAME_IMAGE_LIMITS.side+1,1));assert.equal(wide.status,400);assert.equal(wide.data.code,'IMAGE_DIMENSIONS_INVALID');
      const badKind=await alice.call(`/developer/apps/${game.id}/images?kind=video&rightsConfirmed=true`,'POST',cover,'image/png');assert.equal(badKind.status,400);
      assert.equal((await db.pool.query('SELECT count(*)::int AS n FROM game_images')).rows[0]?.n,0);
      assert.equal(existsSync(imageDir),false,'거부한 그림은 저장하지 않음');
      const added=await alice.image(game.id,'cover',cover);assert.equal(added.status,200,JSON.stringify(added.data));coverImage=added.data as unknown as GameImageView;
      assert.deepEqual({kind:coverImage.kind,type:coverImage.type,width:coverImage.width,height:coverImage.height,bytes:coverImage.bytes},{kind:'cover',type:'image/png',width:64,height:36,bytes:cover.length});
      for(const [data,type] of [[shot,'image/jpeg'],[jpeg(800,600),'image/jpeg'],[webp,'image/webp']] as const){const result=await alice.image(game.id,'screenshot',data,type);assert.equal(result.status,200,JSON.stringify(result.data));shots.push(result.data as unknown as GameImageView);}
      // A PNG sent as JPEG is stored as what its content is.
      assert.equal(shots[0]!.type,'image/png');
      const recorded=(await db.pool.query<{rights_text_version:string;rights_confirmed_by:string}>('SELECT rights_text_version,rights_confirmed_by FROM game_images WHERE id=$1',[coverImage.id])).rows[0]!;
      assert.equal(recorded.rights_text_version,'game-rights-v1');
      const items=await alice.ok<GamePageItemsView>(`/developer/apps/${game.id}/page`);
      assert.equal(items.controls,'방향키로 움직이고 스페이스로 뛴다');assert.equal(items.cover?.id,coverImage.id);assert.deepEqual(items.screenshots.map(s=>s.id),shots.map(s=>s.id));assert.equal(items.screenshotLimit,5);
      // The owner sees the image while the game is not public.
      const own=await alice.call(items.cover!.url.replace('/v1',''));assert.equal(own.status,200);assert.equal(own.headers.get('content-type'),'image/png');assert.deepEqual(own.bytes,cover);
    });
    await t.test('공개 전 게임의 그림과 항목은 공개 조회에 없음',async()=>{
      assert.equal((await guest.call(`/games/${game.id}`)).status,404);
      const hidden=await guest.call(`/games/${game.id}/images/${coverImage.id}`);assert.equal(hidden.status,404);assert.deepEqual(hidden.data,{code:'GAME_UNAVAILABLE',message:'이용할 수 없는 게임입니다.'});
    });
    let first='';
    await t.test('공개하면 목록에 대표 이미지, 소개에 스크린샷·조작법·공개 버전의 업데이트 내용',async()=>{
      first=await version(game.id,'첫 버전 내용');
      await alice.ok(`/developer/apps/${game.id}/releases`,'POST',{versionId:first,revision:await revision(game.id)});
      const list=await guest.ok<PublicGameSummary[]>('/games');assert.equal(list[0]?.coverUrl,`/v1/games/${game.id}/images/${coverImage.id}`);
      assert.equal('screenshots' in list[0]!,false);
      const page=await guest.ok<PublicGameView>(`/games/${game.id}`);
      assert.equal(page.coverUrl,list[0]?.coverUrl);
      assert.deepEqual(page.screenshots,shots.map(s=>`/v1/games/${game.id}/images/${s.id}`));
      assert.equal(page.controls,'방향키로 움직이고 스페이스로 뛴다');assert.equal(page.updateNotes,'첫 버전 내용');
      const image=await guest.call(page.coverUrl!.replace('/v1',''));
      assert.equal(image.status,200);assert.deepEqual(image.bytes,cover);
      assert.equal(image.headers.get('content-type'),'image/png');assert.equal(image.headers.get('x-content-type-options'),'nosniff');
      assert.equal(image.headers.get('cache-control'),'no-store');assert.equal(image.headers.get('content-security-policy'),"default-src 'none'; sandbox");
      assert.equal(image.headers.get('cross-origin-resource-policy'),'same-origin');
      const jpg=await guest.call(page.screenshots[1]!.replace('/v1',''));assert.equal(jpg.headers.get('content-type'),'image/jpeg');
      // The owner's image route is not public.
      assert.equal((await guest.call(`/developer/apps/${game.id}/images/${coverImage.id}`)).status,401);
    });
    await t.test('업데이트 내용은 버전마다: 공개 전 새 버전의 내용은 나오지 않고 공개하면 바뀜',async()=>{
      const second=await version(game.id,'두 번째 버전 내용');
      const before=await guest.call(`/games/${game.id}`);assert.equal(before.data.updateNotes,'첫 버전 내용');
      assert.equal(before.bytes.toString('utf8').includes('두 번째 버전 내용'),false);
      const versions=await alice.ok<Array<{id:string;updateNotes:string}>>(`/developer/apps/${game.id}/versions`);
      assert.deepEqual(versions.map(v=>[v.id,v.updateNotes]),[[second,'두 번째 버전 내용'],[first,'첫 버전 내용']]);
      await alice.ok(`/developer/apps/${game.id}/releases`,'POST',{versionId:second,revision:await revision(game.id)});
      assert.equal((await guest.ok<PublicGameView>(`/games/${game.id}`)).updateNotes,'두 번째 버전 내용');
      // Too long notes are refused.
      assert.equal((await alice.call(`/developer/apps/${game.id}/version-uploads`,'POST',{description:'x',rightsConfirmed:true,noPaymentsOrAdsConfirmed:true,updateNotes:'가'.repeat(2001)})).status,400);
    });
    await t.test('다른 회원은 그림·조작법을 바꾸거나 소유자 경로로 보지 못함',async()=>{
      const r=await revision(game.id);
      assert.equal((await bob.image(game.id,'screenshot',shot)).status,403);
      assert.equal((await bob.call(`/developer/apps/${game.id}/images/${shots[0]!.id}`,'DELETE')).status,403);
      assert.equal((await bob.call(`/developer/apps/${game.id}/images/${coverImage.id}`)).status,403);
      assert.equal((await bob.call(`/developer/apps/${game.id}/page`)).status,403);
      assert.equal((await bob.call(`/developer/apps/${game.id}/info`,'PUT',{name:'가로채기',description:'x',controls:'가로채기',revision:r})).status,403);
      assert.equal((await guest.call(`/developer/apps/${game.id}/images?kind=cover&rightsConfirmed=true`,'POST',cover,'image/png')).status,401);
      const page=await guest.ok<PublicGameView>(`/games/${game.id}`);assert.equal(page.screenshots.length,3);assert.equal(page.controls,'방향키로 움직이고 스페이스로 뛴다');
      assert.equal((await db.pool.query('SELECT count(*)::int AS n FROM game_images WHERE app_id=$1',[game.id])).rows[0]?.n,4);
    });
    await t.test('소유자가 조작법을 고치고 대표 이미지를 바꾸고 스크린샷을 지움',async()=>{
      await alice.ok(`/developer/apps/${game.id}/info`,'PUT',{name:'소개 항목 게임',description:'소개 항목 시험',controls:'마우스로 조작',revision:await revision(game.id)});
      // Without `controls` the info edit keeps the text.
      await alice.ok(`/developer/apps/${game.id}/info`,'PUT',{name:'소개 항목 게임',description:'소개 항목 시험',revision:await revision(game.id)});
      assert.equal((await guest.ok<PublicGameView>(`/games/${game.id}`)).controls,'마우스로 조작');
      const replaced=await alice.image(game.id,'cover',png(40,40));assert.equal(replaced.status,200);
      const next=replaced.data as unknown as GameImageView;
      assert.equal((await guest.call(`/games/${game.id}/images/${coverImage.id}`)).status,404);
      assert.equal(existsSync(join(imageDir,coverImage.id)),false,'바뀐 대표 이미지 파일은 지움');
      assert.equal((await guest.ok<PublicGameView>(`/games/${game.id}`)).coverUrl,`/v1/games/${game.id}/images/${next.id}`);
      await alice.ok(`/developer/apps/${game.id}/images/${shots[1]!.id}`,'DELETE');
      assert.equal(existsSync(join(imageDir,shots[1]!.id)),false);
      assert.equal((await guest.call(`/games/${game.id}/images/${shots[1]!.id}`)).status,404);
      assert.deepEqual((await guest.ok<PublicGameView>(`/games/${game.id}`)).screenshots,[shots[0]!,shots[2]!].map(s=>`/v1/games/${game.id}/images/${s.id}`));
      assert.equal((await alice.call(`/developer/apps/${game.id}/images/${shots[1]!.id}`,'DELETE')).status,404);
      coverImage=next;shots.splice(1,1);
    });
    await t.test('스크린샷 장수는 운영 설정: 기본 5장, 넘으면 거부, 운영자만 바꿈',async()=>{
      for(let i=shots.length;i<5;i++){const result=await alice.image(game.id,'screenshot',png(10+i,10));assert.equal(result.status,200);shots.push(result.data as unknown as GameImageView);}
      const sixth=await alice.image(game.id,'screenshot',shot);assert.equal(sixth.status,409);assert.equal(sixth.data.code,'SCREENSHOT_LIMIT_REACHED');assert.equal(sixth.data.limit,'5');assert.match(String(sixth.data.message),/최대 5장/);
      assert.equal((await alice.ok<ScreenshotLimitSettingView>('/developer/game-screenshot-limit')).limit,5);
      assert.equal((await alice.call('/operator/settings/game-screenshot-limit','PUT',{limit:6,reason:'더 보여 주기'})).status,403);
      assert.equal((await owner.call('/operator/settings/game-screenshot-limit','PUT',{limit:0,reason:'잘못된 값'})).status,400);
      assert.equal((await owner.call('/operator/settings/game-screenshot-limit','PUT',{limit:6})).status,400);
      assert.equal((await owner.ok<ScreenshotLimitSettingView>('/operator/settings/game-screenshot-limit','PUT',{limit:6,reason:'더 보여 주기'})).limit,6);
      assert.equal((await alice.image(game.id,'screenshot',shot)).status,200);
      assert.equal((await alice.image(game.id,'screenshot',shot)).status,409);
      // Lowering the count keeps stored screenshots; only new uploads are refused.
      await owner.ok('/operator/settings/game-screenshot-limit','PUT',{limit:5,reason:'처음 값으로'});
      assert.equal((await guest.ok<PublicGameView>(`/games/${game.id}`)).screenshots.length,6);
      assert.equal((await alice.image(game.id,'screenshot',shot)).status,409);
      const audits=(await db.pool.query<{detail:{limit:number;previous:number}}>("SELECT detail FROM audit_events WHERE action='setting.game_screenshot_limit' ORDER BY created_at")).rows.map(row=>[row.detail.previous,row.detail.limit]);
      assert.deepEqual(audits,[[5,6],[6,5]]);
    });
    await t.test('공개 중단·운영자 중지 동안 그림과 항목은 공개되지 않음 (DEC-0254)',async()=>{
      const urls=[`/games/${game.id}/images/${coverImage.id}`,`/games/${game.id}/images/${shots[0]!.id}`];
      await alice.ok(`/developer/apps/${game.id}/publication`,'PUT',{published:false,revision:await revision(game.id)});
      for(const path of urls)assert.deepEqual((await guest.call(path)).data,{code:'GAME_UNAVAILABLE',message:'이용할 수 없는 게임입니다.'});
      assert.equal((await alice.call(`/developer/apps/${game.id}/images/${coverImage.id}`)).status,200,'소유자는 계속 봄');
      await alice.ok(`/developer/apps/${game.id}/publication`,'PUT',{published:true,revision:await revision(game.id)});
      assert.equal((await guest.call(urls[0]!)).status,200);
      await owner.ok(`/operator/apps/${game.id}/availability`,'PUT',{status:'stopped',reason:'소개 그림 시험',revision:await revision(game.id)});
      for(const path of urls){const result=await guest.call(path);assert.equal(result.status,404);assert.deepEqual(result.data,{code:'GAME_UNAVAILABLE',message:'이용할 수 없는 게임입니다.'});}
      // Members see the same answer; an image ID of another game does not help either.
      assert.equal((await bob.call(urls[0]!)).status,404);
      assert.equal((await guest.call(`/games/${game.id}`)).status,404);
      assert.deepEqual(await guest.ok<unknown[]>('/games'),[]);
      await owner.ok(`/operator/apps/${game.id}/availability`,'PUT',{status:'allowed',reason:'시험 끝',revision:await revision(game.id)});
      assert.equal((await guest.call(urls[0]!)).status,200);
    });
    await t.test('게임을 삭제하면 그림도 공개·소유자 경로에서 사라지고 파일 정리가 지움 (DEC-0258)',async()=>{
      const other=await alice.ok<{id:string}>('/developer/apps','POST',{name:'다른 게임'});
      assert.equal((await alice.image(other.id,'cover',cover)).status,200);
      // An image ID of another game is not served under this game.
      const otherCover=(await alice.ok<GamePageItemsView>(`/developer/apps/${other.id}/page`)).cover!;
      assert.equal((await guest.call(`/games/${game.id}/images/${otherCover.id}`)).status,404);
      await alice.ok(`/developer/apps/${game.id}`,'DELETE',{confirmed:true,revision:await revision(game.id)});
      assert.equal((await guest.call(`/games/${game.id}/images/${coverImage.id}`)).status,404);
      assert.equal((await alice.call(`/developer/apps/${game.id}/images/${coverImage.id}`)).status,404);
      assert.equal((await alice.image(game.id,'screenshot',shot)).status,404);
      const jobs=(await db.pool.query<{kind:string;status:string;targets:string[]}>("SELECT kind,status,targets FROM game_file_cleanups WHERE app_id=$1 ORDER BY kind",[game.id])).rows;
      assert.deepEqual(jobs.map(job=>[job.kind,job.status]),[['images','queued'],['version','queued'],['version','queued']]);
      assert.deepEqual(jobs[0]!.targets,[`game-images/${game.id}/`]);
      assert.ok(existsSync(imageDir));
      while(await workOnce(db,cfg)){/* File cleanup. */}
      assert.equal(existsSync(imageDir),false);
      assert.deepEqual((await db.pool.query<{status:string}>('SELECT status FROM game_file_cleanups WHERE app_id=$1',[game.id])).rows.map(row=>row.status),['completed','completed','completed']);
      // Only the deleted game's images are removed.
      assert.deepEqual(await readdir(join(files,'game-images',other.id)),[otherCover.id]);
      await alice.ok(`/developer/apps/${other.id}`,'DELETE',{confirmed:true,revision:await revision(other.id)});
    });
    await t.test('탈퇴로 삭제된 게임(버전 없이 그림만 있어도)의 그림 파일도 정리',async()=>{
      const bobUser=await bob.ok<UserView>('/me');
      const own=await bob.ok<{id:string}>('/developer/apps','POST',{name:'밥의 게임',creatorName:'밥',controls:'클릭'});
      assert.equal((await bob.image(own.id,'cover',cover)).status,200);
      const receipt=await bob.ok<{receiptId:string}>('/me/withdrawal/prepare','POST',{});
      assert.deepEqual(await bob.ok('/me/withdrawal','POST',{confirmed:true,receiptId:receipt.receiptId,gamesToDelete:1}),{status:'withdrawn',deletedGames:1});
      assert.deepEqual((await db.pool.query<{kind:string}>('SELECT kind FROM game_file_cleanups WHERE app_id=$1',[own.id])).rows.map(row=>row.kind),['images']);
      while(await workOnce(db,cfg)){/* Withdrawal and file cleanup. */}
      assert.equal(existsSync(join(files,'game-images',own.id)),false);
      assert.equal((await db.pool.query<{status:string}>('SELECT status FROM users WHERE id=$1',[bobUser.id])).rows[0]?.status,'withdrawn');
    });
  }finally{
    child.kill('SIGTERM');await new Promise<void>(resolve=>{if(child.exitCode!==null)resolve();else{child.once('exit',()=>resolve());setTimeout(()=>{child.kill('SIGKILL');resolve();},3000).unref();}});
    await db.close();await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);await admin.end();await rm(files,{recursive:true,force:true});
  }
});
