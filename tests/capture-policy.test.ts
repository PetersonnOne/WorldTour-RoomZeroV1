import test from 'node:test';
import assert from 'node:assert/strict';
import {captureRequest} from '../server/capture-policy.ts';
const request={url:'/__room-zero-capture/take-example.webm',method:'POST',origin:'https://localhost:8081',remote:'127.0.0.1',type:'video/webm',length:'4000'};
test('local capture admits a bounded loopback browser upload',()=>{
  assert.deepEqual(captureRequest(request),{filename:'take-example.webm',bytes:4000});
  assert.ok(captureRequest({...request,remote:'::1',origin:'https://[::1]:8081'}));
  assert.ok(captureRequest({...request,url:'/__room-zero-capture/take-example.json',type:'application/json'}));
});
test('capture rejects remote, cross-origin, unsafe paths and unbounded input',()=>{
  for(const patch of [{remote:'192.168.1.20'},{origin:'https://malicious.test:8081'},{origin:'http://localhost:8081'},{origin:'https://localhost:8082'},{method:'GET'},{url:'/__room-zero-capture/../take-example.webm'},{url:'/__room-zero-capture/take-%2e%2e.webm'},{url:'/__room-zero-capture/take-example.exe'},{length:'0'},{length:'-1'},{length:'1e9'},{length:String(65*1024*1024)},{type:'text/html'}])assert.equal(captureRequest({...request,...patch}),null,JSON.stringify(patch));
  assert.equal(captureRequest({...request,url:'/__room-zero-capture/take-example.json',type:'application/json',length:'65537'}),null);
});
