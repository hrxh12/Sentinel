require('dotenv').config();

const crypto=require('crypto');

const { processResult } = require('./services/alerting');

const mongoose=require('mongoose');

const{Worker}=require('bullmq');

const connection=require('./queue/connection');

const Monitor=require('./models/Monitor');

const {runCheck}=require('./services/checker');

const WORKER_ID = process.env.WORKER_ID || `worker-${process.pid}`;
const WORKER_REGION = process.env.WORKER_REGION || 'local';
const LOCK_TTL_MS = Number(process.env.LOCK_TTL_MS) || 30000;
const WORKER_CONCURRENCY = Number(process.env.WORKER_CONCURRENCY) || 1;

async function start(){
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Workker connected to DB');
    //worker banao. dhyaan do: naam 'checks'- WAHI jo queue mein tha
    const worker = new Worker('checks',async(job)=>{
            //job.data, jo scheduler bheja tha
            const {monitorId}=job.data;

            //lock lagao
            const lockKey=`lock:${monitorId}`;
            const token=`${WORKER_ID}:${crypto.randomUUID()}`;
            //'NX' = sirf agar nahi hai.
            const gotLock=await connection.set(lockKey,token,'NX','PX',LOCK_TTL_MS);
            
            // agar taala NHI mila (koi aur worker pehle le gaya), to chhod do.
             if (!gotLock) {
                console.log(`Monitor ${monitorId} already locked, skipping`);
                return;   // yahin se bahar — check mat karo
                }

            const startedAt = new Date();
            try{
                //us id se data base poora monitor nikaalo

                const monitor= await Monitor.findById(monitorId);
                //if monitor nhi toh chhod do
                if(!monitor){
                    console.log(`Monitor ${monitorId} not found, skipping`);
                    return;
                }
                const meta={region:WORKER_REGION,workerId:WORKER_ID,scheduledAt:job.data.scheduledAt,startedAt};
                const result=await runCheck(monitor,meta);
                await processResult(monitor, result.isUp, result.error);
                console.log(`${monitor.name}: ${result.isUp ? 'UP' : 'DOWN'} — status ${result.statusCode} (${result.responseMs}ms)`);
            }finally{
                await connection.eval(
                    'if redis.call("get", KEYS[1]) == ARGV[1] then\n  return redis.call("del", KEYS[1])\nelse return 0 end',
                    1,
                    lockKey,
                    token
                );
            }
        },
        {connection,concurrency:WORKER_CONCURRENCY} //kaunsi reddis se judna hai
    );

    worker.on('completed',(job)=>{
        console.log(`job${job.id} done`);
    });
    worker.on('failed', (job, err) => {
    console.log(`Job ${job.id} failed:`, err.message);
    });
    console.log('Worker is running,waiting for jobs...');
}

start();