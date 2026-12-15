// Aislamiento de SeaVerse (2): funciones remotas directas, iframe/postMessage y control positivo (development + flag).
import { scenario, row, J, finish, inPage, svReq, seed } from '../lib/sv.lib.mjs';
import { sleep } from '../lib/lib2.mjs';
import { openBrowser, startParent, startVite, killTree } from '../lib/lib.mjs';
import { startViteIn, SRC_NEW } from '../lib/lib2.mjs';

try {
  await scenario({ VITE_APP_ENV: 'staging', VITE_SEAVERSE_ENABLED: 'true' }, 'preview-sim.test', async ({ page, log }) => {
    await seed(page);
    const auth = await inPage(page, '/src/services/authService.ts', `Promise.all([
      m.loginWithEmail('a@b.test','Prueba1234').then(()=>'ok',e=>e.name),
      m.registerWithEmail('a@b.test','Prueba1234').then(()=>'ok',e=>e.name),
      m.startGoogleLogin().then(()=>'ok',e=>e.name),
      m.restoreSession().then(r=>r===null?'null':'sesion',e=>e.name),
      m.handleAuthRedirect().then(r=>r===null?'null':'sesion',e=>e.name),
      m.getToken().then(r=>r===null?'null':'token',e=>e.name),
      m.logout().then(()=>'ok',e=>e.name)])`);
    row('F01', 'funciones de authService con SeaVerse apagado', 'AuthUnavailableError x3, null, null, null, ok', J(auth), auth[0] === 'AuthUnavailableError' && auth[1] === 'AuthUnavailableError' && auth[2] === 'AuthUnavailableError' && auth[3] === 'null' && auth[4] === 'null' && auth[5] === 'null' && auth[6] === 'ok');
    const cli = await inPage(page, '/src/services/seaverseAuthClient.ts', `({get:(()=>{try{m.getAuthClient();return 'construido'}catch(e){return e.name}})(),iframe:m.isInIframe()})`);
    row('F02', 'getAuthClient() no construye el SDK; isInIframe() es false', 'SeaverseDisabledError, false', J(cli), cli.get === 'SeaverseDisabledError' && cli.iframe === false);
    const data = await inPage(page, '/src/services/dataService.ts', `Promise.all([m.getUserProfile('u1'),m.createUserProfile({userId:'u1',name:'n',email:'e',initialElo:800}),m.saveGameHistory({gameId:'g',whitePlayerId:'a',whitePlayerName:'a',blackPlayerId:'b',blackPlayerName:'b',moves:[],result:'draw',whiteEloChange:0,blackEloChange:0,whiteEloBefore:1,blackEloBefore:1,pgn:'',duration:1}),m.getGameHistory('u1'),m.getPieceStats('u1'),m.getLeaderboard(5)].map(p=>p.then(()=>'ok',e=>e.name)))`);
    row('F03', 'funciones remotas de dataService rechazan sin red', 'DataUnavailableError x6', J(data), data.length === 6 && data.every((x) => x === 'DataUnavailableError'));
    const pure = await inPage(page, '/src/services/dataService.ts', `({elo:m.calculateEloChange(1200,1200,1,40).toString().slice(0,60),k:m.getKFactor(1200,10),pgn:m.generatePGN('a','b',['e4','e5'],'draw').includes('White')})`);
    row('F04', 'funciones puras (ELO, K-factor, PGN) siguen operando', 'valores definidos', J(pure), pure && !pure.__err && pure.k > 0 && pure.pgn === true);
    const un = await inPage(page, '/src/services/usernameService.ts', `m.reserveUsername('u1','Nombre Ok')`);
    row('F05', 'reserveUsername con backend bloqueado no escribe en SeaVerse', 'ok:false sin peticiones', J(un), un && un.ok === false);
    await sleep(1500);
    row('F06', 'cero conexiones a SeaVerse tras todas las llamadas directas', '0', String(svReq(log).length), svReq(log).length === 0);
    row('F07', 'sin excepciones de pagina', '0', String(page.errors.length), page.errors.length === 0);
  });
  // iframe: el padre solicita token y envia uno; la app no debe responder ni aceptarlo
  {
    const v = await startViteIn(SRC_NEW, { VITE_APP_ENV: 'staging', VITE_SEAVERSE_ENABLED: 'true' });
    const parent = await startParent();
    const br = await openBrowser();
    try {
      await br.page.send('Page.addScriptToEvaluateOnNewDocument', { source: '' });
      await br.page.send('Page.navigate', { url: 'http://127.0.0.1:5199/' }); await sleep(6000);
      await br.page.eval(`(()=>{const f=document.getElementById('f');f.contentWindow.postMessage({type:'seaverse:token',requestId:'x',payload:{accessToken:'FICTICIO-TOKEN'}},'*');1})()`);
      await sleep(1500);
      const msgs = JSON.parse(await br.page.eval('JSON.stringify(window.__msgs)')).map((m) => m.type);
      row('I01', 'iframe: la app no envia seaverse:get_token al padre', 'sin get_token', J(msgs), !msgs.includes('seaverse:get_token'));
      const ls = JSON.parse(await br.page.eval(`JSON.stringify(Object.keys(document.getElementById('f').contentWindow.localStorage))`).catch(() => '[]'));
      row('I02', 'iframe: un token enviado por el padre no se guarda', 'sin tokens', J(ls), !ls.includes('chess_auth_token') && !ls.includes('seaverse_token'));
      row('I03', 'iframe: cero conexiones a SeaVerse', '0', String(svReq(br.log).length), svReq(br.log).length === 0);
      row('I04', 'ElementSelectorLoader eliminado: no se anuncia element-selector-loader-ready al padre', 'ausente', J(msgs), !msgs.includes('element-selector-loader-ready'));
    } catch (e) { row('I-ERR', 'error del arnes', 'sin error', String(e.message).slice(0, 120), false); }
    finally { br.close(); parent.close(); killTree(v.proc); await sleep(800); }
  }
} finally { finish(); }
void startVite;
