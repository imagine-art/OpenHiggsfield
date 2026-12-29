/** Keep the topic out of browser history and links. Saved work always wins on reopen. */
export const hasEpisodes=(id:string)=>['shorts','content-factory','faceless'].includes(id);
let last:{id:string;topic:string}|undefined;
export const rememberTopic=(id:string,topic:string)=>{last={id,topic};};
export const plannerTopic=(id:string)=>last?.id===id?last.topic:'';
