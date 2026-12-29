import {createRoomHub, type RoomRequest} from './room-access.ts';

const hub=createRoomHub();
setInterval(hub.expire,30000);
const worker=globalThis as unknown as {onconnect:(e:MessageEvent)=>void};
worker.onconnect=(event)=>{
  const port=event.ports[0];
  if(!port)return;
  const receive=hub.connect(message=>{
    port.postMessage(message);
    if(message.event==='closed')port.close();
  });
  port.onmessage=(e:MessageEvent<RoomRequest>)=>receive(e.data);
  port.onmessageerror=()=>receive({event:'leave'});
};
