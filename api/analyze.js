const {callModel}=require('./_model.js'),{checkInput,runAnalyze}=require('../lib/agent.js');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return res.status(405).json({error:'POST only'});
 try{
  const b=typeof req.body==='string'?JSON.parse(req.body):req.body,bad=checkInput(b);
  if(bad)return res.status(400).json({error:bad});
  res.status(200).json(await runAnalyze(b,callModel));
 }catch(err){console.error('analyze failed:',err.message);res.status(500).json({error:'Something went wrong. Please try again.'})}
};