import {Router} from 'express';
import {AppError} from '../../bot/global_addons/error_logger.js';
import {publicForm,submitForm,formSubmissions,manageSubmission} from '../../bot/features/form_panels.js';
export function formPanelRoutes(client){const r=Router();r.use('/:guild/:id',(req,res,next)=>{const guild=client.guilds.cache.get(req.params.guild);if(!guild?.available||!/^[a-f0-9-]{36}$/.test(req.params.id))throw new AppError('Form not found',404);req.formGuild=guild;res.set('Cache-Control','private, no-store');next();});
 r.get('/:guild/:id',async(req,res)=>res.json(await publicForm(req.formGuild,req.params.id,req.session.user_data.id)));
 r.post('/:guild/:id',async(req,res)=>res.json(await submitForm(req.formGuild,req.params.id,req.session.user_data.id,req.body)));
 r.get('/:guild/:id/submissions',async(req,res)=>res.json(await formSubmissions(req.formGuild,req.params.id,req.session.user_data.id)));
 r.post('/:guild/:id/submissions/:submission',async(req,res)=>res.json(await manageSubmission(req.formGuild,req.params.id,req.params.submission,req.session.user_data.id,req.body)));
 return r;}
