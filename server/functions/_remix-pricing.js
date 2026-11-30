const {POLICY,netNairaPerCredit,credits}=require('./_credit-policy');
module.exports=usd=>Math.max(credits(usd),Math.ceil(usd*POLICY.usdNaira/(netNairaPerCredit*.8)-1e-12));
