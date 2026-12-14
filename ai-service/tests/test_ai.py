from fastapi.testclient import TestClient
from app.main import app
c=TestClient(app)
def test_health_tools():
 assert c.get('/health').json()['ok']
 assert 'live_ar' in c.get('/v1/tools').json()['roles']['customer']
def test_calculator_engineering():
 r=c.post('/v1/calculator/estimate',json={"surfaces":[{"name":"bath floor","kind":"floor","length_m":3,"width_m":2,"openings":[{"width_m":0.8,"height_m":2.1,"kind":"door"}]}],
 "tile_length_mm":600,"tile_width_mm":600,"pattern":"straight","pieces_per_box":4,"price_per_box_bdt":4600,"box_weight_kg":28})
 assert r.status_code==200; d=r.json(); assert d['net_area_m2']==6.0; assert d['boxes']>=4; assert d['adhesive_bags_20kg']>=1; assert d['skirting_length_m']>0
def test_rag_refuses_without_sources():
 d=c.post('/v1/assistant/ask',json={"question":"price?","documents":[]}).json(); assert d['refused']
 d=c.post('/v1/assistant/ask',json={"question":"tile price","documents":[{"id":"p1","title":"Tile","text":"Tile price is fixed rate."}]}).json(); assert d['citations'][0]['id']=='p1'
def test_scene_ar_and_roles():
 d=c.post('/v1/visualizer/scene',json={"room_length_m":4,"room_width_m":3,"tile_length_mm":600,"tile_width_mm":600}).json()
 assert 'WebXR' in d['live_ar']['technology']
 assert c.post('/v1/transport/quote',json={"distance_km":50,"rate_per_km_bdt":80,"weight_kg":1500,"vehicle_capacity_kg":1000}).json()['trips']==2
 assert c.post('/v1/dealer/forecast',json={"history":[10,12,14],"lead_time_days":7,"current_stock":20}).json()['next_period_forecast']>14
