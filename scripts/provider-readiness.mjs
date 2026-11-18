// Report configuration presence only, never credential values.
const model=process.env.ROOM_ZERO_MODEL??'meta/muse-ember';
console.log(JSON.stringify({openRouterKeyConfigured:Boolean(process.env.OPENROUTER_API_KEY?.trim()),paidAiEnabled:process.env.ROOM_ZERO_ENABLE_PAID_AI==='true',model:['meta/muse-ember','meta/muse-spark-1.3','meta/muse-spark-open'].includes(model)?model:'unapproved'}));
