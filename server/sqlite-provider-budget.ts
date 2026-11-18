import {DatabaseSync} from 'node:sqlite';
import {validProviderSeconds,type ProviderBudget} from './provider-budget.ts';
// Aggregate counters only: no questions, audio, transcripts, keys, player/session IDs or provider receipts.
// Keep this database on a durable private volume in any future hosted deployment.
export function sqliteProviderBudget(file:string,clock:()=>Date=()=>new Date()):ProviderBudget{
  const db=new DatabaseSync(file,{allowExtension:false,timeout:1000});
  try{
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=1000;');
    db.exec('CREATE TABLE IF NOT EXISTS provider_budget (day TEXT PRIMARY KEY,attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 100),audio_seconds REAL NOT NULL CHECK(audio_seconds BETWEEN 0 AND 600)) STRICT');
    const reserve=db.prepare('INSERT INTO provider_budget(day,attempts,audio_seconds) VALUES (?,1,?) ON CONFLICT(day) DO UPDATE SET attempts=attempts+1,audio_seconds=audio_seconds+excluded.audio_seconds WHERE attempts<100 AND audio_seconds+excluded.audio_seconds<=600 RETURNING attempts');
    const prune=db.prepare('DELETE FROM provider_budget WHERE day < ?');
    let closed=false,lastDay='';
    return {
      reserve(seconds=0){
        if(closed||!validProviderSeconds(seconds))return false;
        try{
          const now=clock(),day=now.toISOString().slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
          if(day!==lastDay){const cutoff=new Date(now.getTime()-31*86400000).toISOString().slice(0,10);prune.run(cutoff);lastDay=day;}
          // One atomic conditional UPSERT shares the cap across connections/processes.
          return Boolean(reserve.get(day,seconds));
        }catch{return false;} // Locked, damaged or unavailable ledger must never enable paid fallback.
      },
      close(){if(!closed){closed=true;db.close();}},
    };
  }catch(error){db.close();throw error;}
}
