'use strict';
const {randomUUID}=require('node:crypto');

function newDebit() {return randomUUID();}

function spend(db,uid,amount,debitId=null) {
  return db.rpc('spend_fuse_credits',{uid,amount,debit_id:debitId});
}

function refund(db,uid,amount,debitId,key='submission') {
  if(!debitId)return db.rpc('add_credits',{uid,amount,why:'refund'});
  return db.rpc('refund_fuse_credits',{uid,amount,debit_id:debitId,reason_key:key});
}

function refundJob(db,job) {
  return refund(db,job.user_id,job.credits,job.credit_debit_id,'job:'+job.request_id);
}

module.exports={newDebit,spend,refund,refundJob};
