import os, re, math, time
from collections import Counter, defaultdict
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from .calculator import estimate

app=FastAPI(title="DigiTiles AI Service",version="1.0.0",
 description="AI-powered tools per role. Deterministic/retrieval engines; optional LLM only when a key is configured server-side. No fake prices, stock or AI claims.")
origins=[o.strip() for o in os.getenv("FRONTEND_ORIGINS","http://localhost:3000,https://digitiles.digitiles-axena.workers.dev").split(",") if o.strip()]
app.add_middleware(CORSMiddleware,allow_origins=origins,allow_methods=["GET","POST"],allow_headers=["Content-Type","X-Api-Key"])
_hits=defaultdict(list)
@app.middleware("http")
async def guard(request:Request,call_next):
    if request.url.path!="/health":
        key=os.getenv("AI_SERVICE_API_KEY")
        if key and request.headers.get("x-api-key")!=key: raise HTTPException(401,"Invalid API key")
        ip=request.client.host if request.client else "unknown"; now=time.time()
        _hits[ip]=[t for t in _hits[ip] if now-t<60]
        if len(_hits[ip])>=120: raise HTTPException(429,"Rate limit")
        _hits[ip].append(now)
    return await call_next(request)

class Opening(BaseModel):
    width_m:float=Field(gt=0,le=50); height_m:float=Field(gt=0,le=20); count:int=Field(1,ge=1,le=100); kind:str="opening"
class Surface(BaseModel):
    name:str="surface"; kind:str="floor"; length_m:float=Field(gt=0,le=200); width_m:float=Field(gt=0,le=200); openings:list[Opening]=[]
class CalcReq(BaseModel):
    surfaces:list[Surface]=Field(min_length=1,max_length=50)
    tile_length_mm:float=Field(gt=0,le=3000); tile_width_mm:float=Field(gt=0,le=3000); tile_thickness_mm:float=Field(9,gt=0,le=50)
    pattern:str="straight"; wastage_percent:float|None=Field(None,ge=0,le=50); grout_width_mm:float=Field(3,ge=0,le=20)
    pieces_per_box:int|None=Field(None,gt=0,le=1000); box_coverage_m2:float|None=Field(None,gt=0,le=100)
    price_per_box_bdt:float|None=Field(None,ge=0); box_weight_kg:float|None=Field(None,gt=0,le=200)
    include_skirting:bool=True; trowel_notch_mm:int=8
class Doc(BaseModel): id:str; title:str=""; text:str
class AskReq(BaseModel): question:str=Field(min_length=1,max_length=2000); documents:list[Doc]=Field(default=[],max_length=200); role:str="customer"
class VecItem(BaseModel): id:str; vector:list[float]=Field(min_length=1,max_length=4096)
class ImageReq(BaseModel): query_vector:list[float]=Field(min_length=1,max_length=4096); catalogue:list[VecItem]=Field(max_length=5000); top_k:int=Field(10,ge=1,le=50)
class SceneReq(BaseModel):
    room_length_m:float=Field(gt=0,le=50); room_width_m:float=Field(gt=0,le=50); wall_height_m:float=Field(3,gt=0,le=10)
    tile_length_mm:float=Field(gt=0,le=3000); tile_width_mm:float=Field(gt=0,le=3000); pattern:str="straight"
    texture_url:str|None=None; surface:str="floor"; grout_width_mm:float=3
class SeriesReq(BaseModel): history:list[float]=Field(min_length=2,max_length=365); lead_time_days:float=Field(7,ge=0,le=365); current_stock:float=Field(0,ge=0)
class TransportReq(BaseModel): distance_km:float=Field(gt=0,le=5000); rate_per_km_bdt:float=Field(gt=0); weight_kg:float=Field(0,ge=0); vehicle_capacity_kg:float=Field(1000,gt=0)
class MatchReq(BaseModel): required_skills:list[str]; workers:list[dict]; top_k:int=10
class BriefReq(BaseModel): role:str; goal:str; constraints:list[str]=[]

TOOLS={
 "customer":["rag_assistant","ai_calculator","3d_visualizer","live_ar","image_search"],
 "engineer_architect":["design_brief","ai_calculator","3d_visualizer","live_ar"],
 "dealer":["erp_forecast_reorder","rag_assistant","image_search"],
 "manufacturer":["supply_plan","erp_forecast_reorder"],
 "transport":["per_km_route_quote","load_check"],
 "skilled_worker":["job_match"],
 "admin":["tool_registry","health"]}

@app.get("/health")
def health(): return {"ok":True,"service":"digitiles-ai","llm_configured":bool(os.getenv("GEMINI_API_KEY") or os.getenv("OPENAI_API_KEY"))}
@app.get("/v1/tools")
def tools(): return {"roles":TOOLS,"pricing_model":"free_first_then_subscription","honesty":"deterministic/retrieval unless llm_configured"}
@app.post("/v1/calculator/estimate")
def calc(req:CalcReq):
    if req.pattern not in ("straight","brick","diagonal","herringbone","chevron"): raise HTTPException(422,"Unknown pattern")
    try: return estimate(req)
    except ValueError as e: raise HTTPException(422,str(e))
@app.post("/v1/calculator/advice")
def advice(req:CalcReq):
    r=calc(req); tips=[]
    if r["boxes"]: tips.append(f"Buy {r['boxes']} whole boxes; keep one unopened box from the same lot for future repair if budget allows.")
    tips += r["warnings"]
    tips.append("Confirm substrate flatness, waterproofing where wet, and adhesive/grout datasheets before installation.")
    return {"estimate":r,"advice":tips,"mode":"deterministic_engineering_rules"}
def tokens(s): return re.findall(r"[a-z0-9\u0980-\u09ff]+",s.lower())
@app.post("/v1/assistant/ask")
def ask(req:AskReq):
    if not req.documents: return {"answer":None,"refused":True,"reason":"No source documents supplied; refusing to invent an answer.","citations":[]}
    q=Counter(tokens(req.question)); scored=[]
    for d in req.documents:
        tf=Counter(tokens(d.title+" "+d.text)); score=sum(tf[t] for t in q)
        if score: scored.append((score,d))
    if not scored: return {"answer":None,"refused":True,"reason":"No relevant source found.","citations":[]}
    scored.sort(key=lambda x:-x[0]); top=scored[:3]
    return {"answer":" ".join(d.text[:500] for _,d in top),"refused":False,"citations":[{"id":d.id,"title":d.title} for _,d in top],"mode":"retrieval_rag_no_llm"}
@app.post("/v1/image-search/match")
def image_match(req:ImageReq):
    def cos(a,b):
        n=min(len(a),len(b)); dot=sum(a[i]*b[i] for i in range(n)); na=math.sqrt(sum(x*x for x in a)); nb=math.sqrt(sum(x*x for x in b))
        return dot/(na*nb) if na and nb else 0
    ranked=sorted(({"id":i.id,"score":round(cos(req.query_vector,i.vector),4)} for i in req.catalogue),key=lambda x:-x["score"])
    return {"matches":ranked[:req.top_k],"method":"cosine over client/catalogue image embeddings or colour features"}
@app.post("/v1/visualizer/scene")
def scene(req:SceneReq):
    return {"scene":{"room_m":[req.room_length_m,req.room_width_m,req.wall_height_m],"surface":req.surface,
      "tile_mm":[req.tile_length_mm,req.tile_width_mm],"pattern":req.pattern,"grout_mm":req.grout_width_mm,
      "texture_url":req.texture_url,"texture_label":"actual_product_photo" if req.texture_url else "illustration_no_texture"},
     "live_ar":{"technology":"WebXR immersive-ar + hit-test","requires":"Android Chrome + ARCore + HTTPS","fallback":"photo_mode_then_3d_room",
      "scale":"metres","placement":"floor plane, tile origin at first hit-test mark"},
     "frontend_routes":{ "3d":"/visualizer","live_ar":"/visualizer/ar"}}
def forecast(req:SeriesReq):
    h=req.history; n=len(h); xs=list(range(n)); mx=sum(xs)/n; my=sum(h)/n
    slope=sum((x-mx)*(y-my) for x,y in zip(xs,h))/(sum((x-mx)**2 for x in xs) or 1)
    nxt=max(0.0,my+slope*(n-mx)); daily=nxt
    reorder=max(0.0,daily*req.lead_time_days*1.2-req.current_stock)
    return {"next_period_forecast":round(nxt,2),"trend_per_period":round(slope,3),"reorder_quantity":round(reorder,2),"method":"linear trend + 20% safety stock"}
@app.post("/v1/dealer/forecast")
def dealer(req:SeriesReq): return forecast(req)
@app.post("/v1/manufacturer/supply-plan")
def manufacturer(req:SeriesReq): return {**forecast(req),"note":"Feed dealer demand history; confirm capacity before production."}
@app.post("/v1/transport/quote")
def transport(req:TransportReq):
    trips=math.ceil(req.weight_kg/req.vehicle_capacity_kg) if req.weight_kg else 1
    return {"distance_km":req.distance_km,"rate_per_km_bdt":req.rate_per_km_bdt,"trips":trips,"total_bdt":round(req.distance_km*req.rate_per_km_bdt*trips,2),"pricing":"fixed_per_km_no_bargaining"}
@app.post("/v1/worker/job-match")
def worker(req:MatchReq):
    need={s.lower() for s in req.required_skills}; out=[]
    for w in req.workers:
        skills={str(s).lower() for s in w.get("skills",[])}; score=len(need&skills)/len(need) if need else 0
        out.append({"worker":w,"score":round(score,3),"matched":sorted(need&skills)})
    return {"matches":sorted(out,key=lambda x:-x["score"])[:req.top_k]}
@app.post("/v1/professional/design-brief")
def brief(req:BriefReq):
    return {"role":req.role,"goal":req.goal,"constraints":req.constraints,
     "checklist":["measure and photograph site","confirm budget and tile format","run AI calculator","preview in 3D/photo/AR","confirm lot, shade and delivery before order"]}
