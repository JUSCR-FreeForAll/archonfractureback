function phoenix(e) {
  return {state:e?.gateVerified===true && e?.pauseState==='unpaused' && e?.recoveryApproved===true && e?.healthVerified===true ? 'review_required':'blocked', externalActions:false};
}
function privateTime(e) {
  return ['0_m','0_f'].includes(e?.origin) && ['draft','revise','review'].includes(e?.operation) ? {state:'private_only',realm:2,monetary:false,externalActions:false} : {state:'blocked',externalActions:false};
}
function programStatus(a,owner) {
  return !a ? 'not_found' : a.executable===true && a.owner===owner ? 'executable_owner_matches':'mismatch';
}
module.exports={phoenix,privateTime,programStatus};
