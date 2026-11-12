import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { validateScore } from '../src/game/rules';
const app=express();app.use(cors());app.use(express.json({limit:'1mb'}));
const dbPath=process.env.DB_PATH||path.join(process.cwd(),'night-swarm.sqlite');
const db=new Database(dbPath);db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'player');
CREATE TABLE IF NOT EXISTS scores(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL REFERENCES users(id),score INTEGER NOT NULL,kills INTEGER NOT NULL,duration INTEGER NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS runs(user_id INTEGER PRIMARY KEY REFERENCES users(id),run_json TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
const secret=process.env.JWT_SECRET||'development-secret-change-me';
type AuthReq=express.Request&{user?:{id:number;username:string;role:string}};
function auth(req:AuthReq,res:express.Response,next:express.NextFunction){const h=req.headers.authorization;if(!h?.startsWith('Bearer '))return res.status(401).json({error:'Unauthorized'});try{req.user=jwt.verify(h.slice(7),secret) as any;next();}catch{return res.status(401).json({error:'Unauthorized'});}}
function sign(u:any){return jwt.sign({id:u.id,username:u.username,role:u.role},secret,{expiresIn:'30d'});}
app.post('/api/register',async(req,res)=>{const {username,password}=req.body||{};if(typeof username!=='string'||!/^[A-Za-z0-9_]{3,16}$/.test(username)||typeof password!=='string'||password.length<8)return res.status(400).json({error:'Username must be 3–16 letters, numbers or underscores; password must be at least 8 characters.'});try{const hash=await bcrypt.hash(password,10);const info=db.prepare('INSERT INTO users(username,password_hash) VALUES(?,?)').run(username,hash);const user={id:Number(info.lastInsertRowid),username,role:'player'};res.json({token:sign(user),user});}catch(e:any){if(String(e).includes('UNIQUE'))return res.status(409).json({error:'Username already exists'});res.status(500).json({error:'Could not create account'});}});
app.post('/api/login',async(req,res)=>{const {username,password}=req.body||{};const u=db.prepare('SELECT * FROM users WHERE username=?').get(username) as any;if(!u||!await bcrypt.compare(password||'',u.password_hash))return res.status(401).json({error:'Invalid username or password'});res.json({token:sign(u),user:{id:u.id,username:u.username,role:u.role}});});
app.get('/api/me',auth,(req:AuthReq,res)=>{const best=db.prepare('SELECT MAX(score) as best FROM scores WHERE user_id=?').get(req.user!.id) as any;res.json({user:req.user,personalBest:best?.best||0});});
app.post('/api/scores',auth,(req:AuthReq,res)=>{const {score,kills,duration}=req.body||{};if(!validateScore({score,kills,duration}))return res.status(400).json({error:'Invalid score'});const info=db.prepare('INSERT INTO scores(user_id,score,kills,duration) VALUES(?,?,?,?)').run(req.user!.id,score,kills,duration);res.status(201).json({id:info.lastInsertRowid});});
app.get('/api/leaderboard',(_req,res)=>{const rows=db.prepare(`SELECT s.id,u.username,s.score,s.kills,s.duration,s.created_at FROM scores s JOIN users u ON u.id=s.user_id ORDER BY s.score DESC,s.id ASC LIMIT 10`).all();res.json(rows);});
app.delete('/api/scores/:id',auth,(req:AuthReq,res)=>{if(req.user!.role!=='admin')return res.status(403).json({error:'Forbidden'});db.prepare('DELETE FROM scores WHERE id=?').run(Number(req.params.id));res.status(204).end();});
app.get('/api/run',auth,(req:AuthReq,res)=>{const row=db.prepare('SELECT run_json,updated_at FROM runs WHERE user_id=?').get(req.user!.id) as any;res.json({run:row?JSON.parse(row.run_json):null,updatedAt:row?.updated_at||null});});
app.put('/api/run',auth,(req:AuthReq,res)=>{const run=req.body?.run;if(!run||typeof run!=='object'||!Number.isFinite(run.level)||!Number.isFinite(run.xp)||!Number.isFinite(run.elapsed))return res.status(400).json({error:'Invalid run'});db.prepare(`INSERT INTO runs(user_id,run_json,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET run_json=excluded.run_json,updated_at=CURRENT_TIMESTAMP`).run(req.user!.id,JSON.stringify(run));res.status(204).end();});
app.delete('/api/run',auth,(req:AuthReq,res)=>{db.prepare('DELETE FROM runs WHERE user_id=?').run(req.user!.id);res.status(204).end();});
const port=Number(process.env.PORT||3001);app.listen(port,()=>console.log(`Night Swarm API listening on ${port}`));