'use strict';
const {membership}=require('../../atelier-v2/academy-prices');

function validTransaction(tx, meta=tx.metadata||{}) {
  return tx.status==='success' && tx.currency==='NGN' &&
    Number(tx.amount)===membership.amount*100 && Number(meta.amount_naira)===membership.amount &&
    meta.pack===membership.pack && typeof meta.user_id==='string' && !!tx.reference;
}

async function fulfill(db,userId,reference,tx) {
  if(!validTransaction(tx)||tx.reference!==reference||tx.metadata.user_id!==userId)throw Error('Membership payment mismatch');
  const result=await db.rpc('fulfill_academy_membership',{p_user_id:userId,p_reference:reference,p_raw:tx});
  if(result.error)throw result.error;
  const row=Array.isArray(result.data)?result.data[0]:result.data;
  if(row?.payment_status!=='success')throw Error('Membership payment could not be confirmed');
  if(row.processed){
    try{await require('./_payout').sweepToBank(db,membership.amount,reference);}
    catch(error){console.error('membership payout sweep failed',error.message);}
  }
  return row;
}

async function status(db,uid) {
  const now=new Date().toISOString();
  const {data,error}=await db.from('academy_membership_periods').select('starts_at,ends_at,credits_remaining')
    .eq('user_id',uid).gt('ends_at',now).order('starts_at',{ascending:true});
  if(error)throw error;
  const current=data?.find(period=>Date.parse(period.starts_at)<=Date.parse(now));
  return {
    active:!!current,
    currentPeriodEndsAt:current?.ends_at||null,
    accessEndsAt:data?.at(-1)?.ends_at||null,
    creditsRemaining:current?.credits_remaining||0
  };
}

module.exports={membership,validTransaction,fulfill,status};
