"""Engineering tile estimator. Deterministic maths, no invented prices/stock."""
import math
PATTERN_WASTAGE={"straight":0.06,"brick":0.09,"diagonal":0.11,"herringbone":0.14,"chevron":0.15}
def estimate(req):
    warnings=[]; surfaces=[]
    total_net=total_gross=tiles_needed=0.0; skirting_m=0.0
    for s in req.surfaces:
        gross=s.length_m*s.width_m
        # Door/window openings subtract from walls; on a floor they only affect skirting.
        openings=sum(o.width_m*o.height_m*o.count for o in s.openings) if s.kind=="wall" else 0.0
        if openings>=gross: warnings.append(f"{s.name}: openings cover the whole surface; check measurements.")
        net=max(0.0,gross-openings)
        wastage=req.wastage_percent/100 if req.wastage_percent is not None else PATTERN_WASTAGE[req.pattern]
        tile_area=(req.tile_length_mm/1000)*(req.tile_width_mm/1000)
        tiles=math.ceil(net*(1+wastage)/tile_area) if net else 0
        surfaces.append({"name":s.name,"kind":s.kind,"gross_area_m2":round(gross,3),"openings_m2":round(openings,3),"net_area_m2":round(net,3),"tiles_with_wastage":tiles})
        total_net+=net; total_gross+=gross; tiles_needed+=tiles
        if s.kind=="floor" and req.include_skirting:
            skirting_m+=max(0.0,2*(s.length_m+s.width_m)-sum(o.width_m*o.count for o in s.openings if o.kind=="door"))
    tile_area=(req.tile_length_mm/1000)*(req.tile_width_mm/1000)
    pieces_per_box=req.pieces_per_box or (max(1,round(req.box_coverage_m2/tile_area)) if req.box_coverage_m2 else None)
    if not pieces_per_box: raise ValueError("Provide pieces_per_box or box_coverage_m2")
    boxes=math.ceil(tiles_needed/pieces_per_box) if tiles_needed else 0
    skirting_tiles=math.ceil(skirting_m/(req.tile_length_mm/1000)) if skirting_m else 0
    # Adhesive: coverage falls as trowel notch grows; values are planning ranges, label as estimate.
    adhesive_kg_per_m2={4:2.2,6:3.0,8:3.8,10:4.6,12:5.4}.get(req.trowel_notch_mm,3.8)
    adhesive_kg=total_net*adhesive_kg_per_m2
    # Grout kg/m2 approx: joint volume per m2 * density 1600, tile thickness in m.
    grout_kg=total_net*((req.tile_length_mm+req.tile_width_mm)/(req.tile_length_mm*req.tile_width_mm))*req.grout_width_mm*req.tile_thickness_mm*1.6
    spacers=math.ceil(tiles_needed*4)  # cross spacers planning count
    clips=math.ceil(tiles_needed*2) if max(req.tile_length_mm,req.tile_width_mm)>=600 else 0
    weight_kg=boxes*req.box_weight_kg if req.box_weight_kg else None
    cost=boxes*req.price_per_box_bdt if req.price_per_box_bdt else None
    if req.pattern in ("herringbone","chevron") and min(req.tile_length_mm,req.tile_width_mm)>300:
        warnings.append("Herringbone/chevron usually needs plank-format tiles; verify tile format.")
    if max(req.tile_length_mm,req.tile_width_mm)>=600:
        warnings.append("Large-format tile: use levelling clips, back-buttering and a flat substrate check.")
    if total_net>25: warnings.append("Plan movement/expansion joints and do not tile over structural joints.")
    return {"surfaces":surfaces,"net_area_m2":round(total_net,3),"gross_area_m2":round(total_gross,3),
      "pattern":req.pattern,"wastage_percent":round((req.wastage_percent if req.wastage_percent is not None else PATTERN_WASTAGE[req.pattern]*100),1),
      "tiles_needed":int(tiles_needed),"pieces_per_box":int(pieces_per_box),"boxes":int(boxes),
      "skirting_length_m":round(skirting_m,2),"skirting_tiles":int(skirting_tiles),
      "adhesive_kg_estimate":round(adhesive_kg,1),"adhesive_bags_20kg":math.ceil(adhesive_kg/20) if adhesive_kg else 0,
      "grout_kg_estimate":round(grout_kg,2),"spacers_estimate":int(spacers),"levelling_clips_estimate":int(clips),
      "estimated_weight_kg":round(weight_kg,1) if weight_kg else None,"tile_cost_bdt":round(cost,2) if cost else None,
      "warnings":warnings,"method":"net area after openings + pattern wastage; whole tiles/boxes; adhesive/grout are planning estimates, confirm with product datasheet"}
